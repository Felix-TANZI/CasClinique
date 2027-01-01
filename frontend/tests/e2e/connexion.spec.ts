import { expect, test } from "@playwright/test";
import { seConnecter, verifierAccessibilite, verifierLargeur, type Compte } from "./outils";

const ACCUEILS: [Compte, string][] = [
  ["apprenant1", "/apprenant"],
  ["expert.infectio", "/expert"],
  ["admin", "/admin/comptes"],
];

for (const [compte, accueil] of ACCUEILS) {
  test(`${compte} arrive sur ${accueil}`, async ({ page }) => {
    await seConnecter(page, compte);
    await expect(page).toHaveURL(new RegExp(`${accueil}$`));
    await page.goto("/connexion");
    await expect(page).toHaveURL(new RegExp(`${accueil}$`));
  });
}

test("l’espace d’un autre rôle renvoie à son propre accueil", async ({ page }) => {
  await seConnecter(page, "apprenant1");
  for (const adresse of ["/admin/comptes", "/expert"]) {
    await page.goto(adresse);
    await expect(page).toHaveURL(/\/apprenant$/);
  }
});

test("sans connexion, tout espace renvoie à la connexion", async ({ page }) => {
  for (const adresse of ["/", "/apprenant", "/expert", "/admin/journal"]) {
    await page.goto(adresse);
    await expect(page).toHaveURL(/\/connexion$/);
  }
});

test("les champs vides sont signalés", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByLabel("Identifiant")).toHaveAccessibleDescription("Saisissez votre identifiant.");
  await expect(page.getByLabel("Identifiant")).toBeFocused();
  await expect(page.getByLabel("Mot de passe", { exact: true })).toHaveAccessibleDescription("Saisissez votre mot de passe.");
  await verifierAccessibilite(page);
});

test("des identifiants faux sont refusés sans dire lequel", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByLabel("Identifiant").fill(`inconnu-${Date.now()}`);
  await page.getByLabel("Mot de passe", { exact: true }).fill("mauvais mot de passe");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText("Identifiant ou mot de passe incorrect.")).toBeVisible();
  await expect(page.getByLabel("Mot de passe", { exact: true })).toHaveValue("");
  await expect(page).toHaveURL(/\/connexion$/);
});

test("la déconnexion ferme vraiment la session", async ({ page }) => {
  await seConnecter(page, "admin");
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/connexion$/);
  await page.goto("/admin/comptes");
  await expect(page).toHaveURL(/\/connexion$/);
});

test("la page est accessible et tient dans l’écran", async ({ page }) => {
  await page.goto("/connexion?expiree=1");
  await expect(page.getByText("Votre session a expiré.")).toBeVisible();
  await verifierAccessibilite(page);
  await verifierLargeur(page);
});
