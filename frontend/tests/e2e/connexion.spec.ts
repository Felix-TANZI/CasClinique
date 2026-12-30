import { expect, test, type Page } from "@playwright/test";
import { seConnecter, verifierAccessibilite, verifierLargeur, type Compte } from "./outils";

const CAPTURES = process.env.DOSSIER_CAPTURES;
const capturer = async (page: Page, nom: string) => {
  if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/${test.info().project.name}-${nom}.png` });
};

const ESPACES: [Compte, RegExp][] = [
  ["admin", /\/admin\/comptes$/],
  ["expert.infectio", /\/expert$/],
  ["apprenant1", /\/apprenant$/],
];

test.describe("TF01 : connexion et rôles", () => {
  for (const [compte, espace] of ESPACES) {
    test(`${compte} arrive dans son espace et ne peut pas ouvrir les autres`, async ({ page }) => {
      await seConnecter(page, compte);
      await expect(page).toHaveURL(espace);
      for (const autre of ["/admin/comptes", "/admin/journal", "/expert", "/apprenant"]) {
        if (espace.test(autre) || (compte === "admin" && autre.startsWith("/admin"))) continue;
        await page.goto(autre);
        await expect(page).toHaveURL(espace);
      }
      await page.goto("/connexion");
      await expect(page).toHaveURL(espace);
    });
  }

  test("un mot de passe faux et un identifiant inconnu donnent la même réponse", async ({ page }) => {
    await page.goto("/connexion");
    const messages: (string | null)[] = [];
    for (const identifiant of ["admin", `absent-${Date.now()}`]) {
      await page.getByLabel("Identifiant").fill(identifiant);
      await page.getByLabel("Mot de passe", { exact: true }).fill("mot de passe faux");
      const reponse = page.waitForResponse("**/api/auth/login");
      await page.getByRole("button", { name: "Se connecter" }).click();
      expect((await reponse).status()).toBe(401);
      const alerte = page.locator("form").getByRole("alert");
      await expect(alerte).toBeVisible();
      messages.push(await alerte.textContent());
      await expect(page.getByLabel("Mot de passe", { exact: true })).toHaveValue("");
    }
    expect(messages[0]).toBe("Identifiant ou mot de passe incorrect.");
    expect(messages[1]).toBe(messages[0]);
    await expect(page).toHaveURL(/\/connexion$/);
  });

  test("après dix échecs, la limite d'essais est annoncée", async ({ page, baseURL }) => {
    const identifiant = `limite-${Date.now()}`;
    const headers = { Origin: baseURL!, "X-Requested-With": "fetch" };
    for (let i = 0; i < 10; i++) {
      const refus = await page.request.post("/api/auth/login", { headers, data: { identifiant, mot_de_passe: "faux" } });
      expect(refus.status()).toBe(401);
    }
    await page.goto("/connexion");
    await page.getByLabel("Identifiant").fill(identifiant);
    await page.getByLabel("Mot de passe", { exact: true }).fill("faux");
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.locator("form").getByRole("alert")).toHaveText("Trop de tentatives. Réessayez dans cinq minutes.");
    await expect(page.getByRole("button", { name: "Se connecter" })).toBeEnabled();
  });

  test("sans session, un espace protégé renvoie à la connexion", async ({ page }) => {
    for (const adresse of ["/admin/comptes", "/admin/extractions", "/expert", "/apprenant"]) {
      await page.goto(adresse);
      await expect(page).toHaveURL(/\/connexion/);
    }
  });
});

test("la session tient dans un cookie HttpOnly et SameSite=Strict, sans stockage navigateur", async ({ page, context }) => {
  await seConnecter(page, "admin");
  const cookies = await context.cookies();
  const session = cookies.find((c) => c.name.endsWith("session"));
  expect(session).toMatchObject({ httpOnly: true, sameSite: "Strict", path: "/" });
  expect(await page.evaluate(() => document.cookie)).toBe("");
  const etat = await context.storageState({ indexedDB: true });
  expect(etat.origins).toEqual([]);
  const outil = await context.newCDPSession(page);
  const { entries } = await outil.send("DOMStorage.getDOMStorageItems", {
    storageId: { securityOrigin: new URL(page.url()).origin, isLocalStorage: false },
  });
  // Clés « __next » : outil de développement de Next, absent en production.
  expect(entries.map(([cle]) => cle).filter((cle) => !cle?.startsWith("__next"))).toEqual([]);
});

test("se déconnecter ferme la session", async ({ page, context }) => {
  await seConnecter(page, "admin");
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/connexion$/);
  expect((await context.cookies()).filter((c) => c.name.endsWith("session"))).toEqual([]);
  await page.goto("/admin/comptes");
  await expect(page).toHaveURL(/\/connexion$/);
});

test("sans JavaScript, le formulaire ne peut pas exposer le mot de passe", async ({ browser, baseURL }) => {
  const contexte = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await contexte.newPage();
  await page.goto("/connexion");
  await expect(page.getByRole("button", { name: "Se connecter" })).toBeDisabled();
  await expect(page.locator("form")).toHaveAttribute("method", "post");
  await page.getByLabel("Identifiant").fill("admin");
  await page.getByLabel("Mot de passe", { exact: true }).fill("secret-visible");
  await page.keyboard.press("Enter");
  expect(page.url()).toBe(`${baseURL}/connexion`);
  await contexte.close();
});

test("champs vides, mot de passe visible et session expirée", async ({ page }) => {
  const erreurs: string[] = [];
  page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
  page.on("pageerror", (e) => erreurs.push(e.message));
  await page.goto("/connexion?expiree=1");
  await expect(page.getByText("Votre session a expiré.")).toBeVisible();
  await verifierAccessibilite(page);
  await verifierLargeur(page);
  await capturer(page, "connexion");

  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText("Saisissez votre identifiant.")).toBeVisible();
  await expect(page.getByLabel("Identifiant")).toBeFocused();

  const secret = page.getByLabel("Mot de passe", { exact: true });
  await secret.fill("abc");
  await expect(secret).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Afficher le mot de passe" }).click();
  await expect(secret).toHaveAttribute("type", "text");
  await verifierAccessibilite(page);
  await verifierLargeur(page);
  await capturer(page, "connexion-erreurs");
  expect(erreurs).toEqual([]);
});
