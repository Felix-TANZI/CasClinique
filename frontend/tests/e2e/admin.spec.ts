import { expect, test, type Page } from "@playwright/test";
import { seConnecter, verifierAccessibilite, verifierLargeur } from "./outils";

const CAPTURES = process.env.DOSSIER_CAPTURES;
const erreurs: string[] = [];
const unique = (prefixe: string) => `${prefixe}-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;

test.beforeEach(async ({ page }) => {
  erreurs.length = 0;
  page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
  page.on("pageerror", (e) => erreurs.push(e.message));
  await seConnecter(page, "admin");
});
test.afterEach(() => expect(erreurs).toEqual([]));

async function controler(page: Page, nom: string) {
  await verifierAccessibilite(page);
  await verifierLargeur(page);
  if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/${test.info().project.name}-${nom}.png` });
}

// Ligne du tableau sur ordinateur, élément de la liste sur mobile.
const ligne = (page: Page, texte: string) => page.getByRole("row").or(page.getByRole("listitem")).filter({ hasText: texte });

test("/admin mène aux comptes", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/comptes$/);
});

test("créer un expert, le modifier, le désactiver puis le réactiver", async ({ page }) => {
  const identifiant = unique("expert");
  await expect(ligne(page, "expert.infectio").first()).toBeVisible();
  await controler(page, "comptes");

  await page.getByRole("button", { name: "Créer un compte" }).click();
  const fenetre = page.getByRole("dialog");
  await expect(fenetre.getByLabel("Spécialité")).toHaveCount(0);
  await fenetre.getByLabel("Rôle").selectOption("expert");
  await fenetre.getByLabel("Mot de passe", { exact: true }).fill("court");
  await fenetre.getByRole("button", { name: "Créer le compte" }).click();
  await expect(fenetre.getByText("Deux caractères au minimum.")).toBeVisible();
  await expect(fenetre.getByText("Choisissez la spécialité de l’expert.")).toBeVisible();
  await expect(fenetre.getByLabel("Nom complet")).toBeFocused();
  await controler(page, "compte-erreurs");

  await fenetre.getByLabel("Nom complet").fill(`Test ${identifiant}`);
  await fenetre.getByLabel("Identifiant").fill(identifiant);
  await fenetre.getByLabel("Spécialité").selectOption({ label: "Cardiologie" });
  await fenetre.getByLabel("Mot de passe", { exact: true }).fill(`mdp-${identifiant}-long`);
  await fenetre.getByRole("button", { name: "Créer le compte" }).click();
  await expect(fenetre).toBeHidden();

  await page.getByLabel("Rechercher un compte").fill(identifiant.toUpperCase());
  await page.getByLabel("Filtrer par rôle").selectOption("expert");
  await expect(ligne(page, identifiant)).toHaveCount(1);
  await expect(ligne(page, identifiant)).toContainText("Cardiologie");
  await expect(ligne(page, identifiant)).toContainText("Actif");

  await page.getByRole("button", { name: `Modifier Test ${identifiant}` }).click();
  await fenetre.getByLabel("Nom complet").fill(`Test ${identifiant} bis`);
  await fenetre.getByRole("button", { name: "Enregistrer" }).click();
  await expect(ligne(page, `Test ${identifiant} bis`)).toBeVisible();

  await page.getByRole("button", { name: `Désactiver Test ${identifiant} bis` }).click();
  await controler(page, "compte-confirmation");
  await fenetre.getByRole("button", { name: "Désactiver" }).click();
  await expect(ligne(page, identifiant)).toContainText("Désactivé");
  await page.getByRole("button", { name: `Activer Test ${identifiant} bis` }).click();
  await fenetre.getByRole("button", { name: "Activer" }).click();
  await expect(ligne(page, identifiant)).toContainText("Actif");
});

test("un identifiant déjà pris est signalé sur le champ", async ({ page }) => {
  await page.getByRole("button", { name: "Créer un compte" }).click();
  const fenetre = page.getByRole("dialog");
  await fenetre.getByLabel("Nom complet").fill("Doublon");
  await fenetre.getByLabel("Identifiant").fill("ADMIN");
  await fenetre.getByLabel("Mot de passe", { exact: true }).fill("un-secret-assez-long");
  await fenetre.getByRole("button", { name: "Créer le compte" }).click();
  await expect(fenetre.getByText("Cet identifiant est déjà utilisé.")).toBeVisible();
  await expect(fenetre.getByLabel("Identifiant")).toBeFocused();
  expect(erreurs.splice(0).every((e) => e.includes("409"))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(fenetre).toBeHidden();
});

test("son propre compte ne peut être ni désactivé ni rétrogradé", async ({ page }) => {
  const mienne = ligne(page, "Vous");
  await expect(mienne.getByRole("button", { name: "Votre propre compte ne peut pas être désactivé" })).toBeDisabled();
  await mienne.getByRole("button", { name: /^Modifier/ }).click();
  const fenetre = page.getByRole("dialog");
  await expect(fenetre.getByLabel("Rôle")).toBeDisabled();
  await expect(fenetre.getByText("Votre propre compte ne peut être ni désactivé ni rétrogradé.")).toBeVisible();
  await controler(page, "compte-propre");
});

test("ajouter une spécialité, la proposer à un expert, puis la désactiver", async ({ page }) => {
  const nom = unique("Spécialité");
  await page.goto("/admin/specialites");
  await expect(ligne(page, "Cardiologie")).toBeVisible();
  await controler(page, "specialites");
  await page.getByRole("button", { name: "Ajouter une spécialité" }).click();
  const fenetre = page.getByRole("dialog");
  await fenetre.getByLabel("Nom").fill(nom);
  await fenetre.getByLabel("Pathologies").fill("Asthme\n\n Pneumonie \nAsthme");
  await controler(page, "specialite-fenetre");
  await fenetre.getByRole("button", { name: "Ajouter la spécialité" }).click();
  await expect(ligne(page, nom)).toContainText("Asthme, Pneumonie");

  // Au clavier : en développement, le badge de Next recouvre cette entrée sur mobile.
  await page.getByRole("link", { name: "Comptes" }).press("Enter");
  await page.getByRole("button", { name: "Créer un compte" }).click();
  await fenetre.getByLabel("Rôle").selectOption("expert");
  await expect(fenetre.getByLabel("Spécialité").getByRole("option", { name: nom })).toHaveCount(1);
  await fenetre.getByRole("button", { name: "Annuler" }).click();

  await page.getByRole("link", { name: "Spécialités" }).click();
  await page.getByRole("button", { name: `Désactiver ${nom}` }).click();
  await fenetre.getByRole("button", { name: "Désactiver" }).click();
  await expect(ligne(page, nom)).toContainText("Désactivée");
});

test("TF02 : deux extractions identiques ne créent aucun doublon", async ({ page }) => {
  await page.goto("/admin/extractions");
  const lancer = page.getByRole("button", { name: "Lancer une extraction" });
  await expect(lancer).toBeEnabled();
  const total = async () => ((await (await page.request.get("/api/cases?taille=1")).json()) as { total: number }).total;
  const extraire = async () => {
    await lancer.click();
    await expect(page.getByRole("button", { name: "Extraction en cours" })).toBeDisabled();
    await expect(lancer).toBeEnabled({ timeout: 15_000 });
    const liste = (await (await page.request.get("/api/extractions")).json()) as { lancee_le: string; consultations_lues: number; cas_crees: number; doublons_ignores: number; erreurs: { code: string }[] }[];
    return liste.sort((a, b) => b.lancee_le.localeCompare(a.lancee_le))[0]!;
  };
  await extraire();
  const avant = await total();
  const seconde = await extraire();
  expect(seconde.cas_crees).toBe(0);
  // La base fictive du backend contient une consultation d'une spécialité non déclarée, refusée à chaque fois.
  expect(seconde.erreurs.filter((e) => e.code !== "specialite_inconnue")).toEqual([]);
  expect(seconde.doublons_ignores + seconde.erreurs.length).toBe(seconde.consultations_lues);
  expect(await total()).toBe(avant);

  await expect(page.getByText(seconde.erreurs.length ? "Partielle" : "Réussie").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Extraction terminée, 0 cas créé").first()).toBeVisible();
  await controler(page, "extractions");
});

test("les erreurs d'une extraction se déplient et un échec se réessaie", async ({ page }) => {
  let panne = true;
  await page.route("**/api/extractions", (route) =>
    panne
      ? route.fulfill({ status: 422, json: { code: "panne", message: "Historique illisible." } })
      : route.fulfill({
          json: [
            {
              id: "x1", statut: "partielle", lancee_le: "2026-12-30T08:00:00Z", terminee_le: "2026-12-30T08:00:03Z", auteur: "Administration",
              consultations_lues: 12, cas_crees: 9, doublons_ignores: 2, champs_suspects: 3,
              erreurs: [{ code: "specialite_inconnue", message: "Une consultation relève d’une spécialité non déclarée." }],
            },
            {
              id: "x2", statut: "en_cours", lancee_le: "2026-12-30T09:00:00Z", terminee_le: null, auteur: "Administration",
              consultations_lues: 0, cas_crees: 0, doublons_ignores: 0, champs_suspects: 0, erreurs: [],
            },
          ],
        }),
  );
  await page.goto("/admin/extractions");
  await expect(page.getByText("Historique illisible.")).toBeVisible();
  expect(erreurs.splice(0).every((e) => e.includes("422"))).toBe(true);
  panne = false;
  await page.getByRole("button", { name: "Réessayer" }).click();
  await page.getByText("1 erreur").filter({ visible: true }).click();
  await expect(page.getByText("spécialité non déclarée").filter({ visible: true })).toBeVisible();
  await controler(page, "extractions-erreurs");
});

test("le journal date, attribue, filtre et pagine les événements", async ({ page, playwright, baseURL }) => {
  const anonyme = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Origin: baseURL!, "X-Requested-With": "fetch" } });
  const refus = await anonyme.post("/api/auth/login", { data: { identifiant: "admin", mot_de_passe: "faux" } });
  expect(refus.status()).toBe(401);
  // Identifiants distincts : dix échecs sur le même déclencheraient la limite d'essais.
  for (let i = 0; i < 21; i++) await anonyme.post("/api/auth/login", { data: { identifiant: unique("absent"), mot_de_passe: "faux" } });
  await anonyme.dispose();

  await page.goto("/admin/journal");
  await page.getByLabel("Filtrer par action").selectOption("connexion");
  await expect(ligne(page, "Refus").first()).toContainText(/\d{2}\/\d{2}\/\d{4}/);
  await controler(page, "journal");
  await page.getByRole("button", { name: "Page suivante" }).click();
  await expect(page.getByText(/^Page 2 sur \d+$/)).toBeVisible();
  await expect(ligne(page, "admin").filter({ hasText: "Refus" }).first()).toBeVisible();

  await page.getByLabel("Filtrer par action").selectOption("extraction");
  await expect(page.getByText(/^Page 2/)).toHaveCount(0);
  await expect(ligne(page, "Connexion")).toHaveCount(0);
});
