import { expect, test } from "@playwright/test";
import { seConnecter, verifierAccessibilite, verifierLargeur } from "./outils";

const unique = () => `${Date.now()}`.slice(-9);

test.beforeEach(async ({ page }) => seConnecter(page, "admin"));

test("les quatre écrans sont accessibles et tiennent dans l’écran", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/comptes$/);
  for (const [nom, tableau] of [["Comptes", "Comptes"], ["Spécialités", "Spécialités"], ["Extractions", null], ["Journal", "Journal d’audit"]] as const) {
    await page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: nom }).click();
    await expect(page.getByRole("heading", { level: 1, name: nom })).toBeVisible();
    if (tableau) await expect(page.getByRole("table", { name: tableau })).toBeVisible();
    await expect(page.getByText(/^Chargement/)).toHaveCount(0);
    await verifierAccessibilite(page);
    await verifierLargeur(page);
  }
});

test("créer, modifier puis désactiver un compte", async ({ page }) => {
  const identifiant = `essai-${unique()}`;
  await page.getByRole("button", { name: "Créer un compte" }).click();
  const fenetre = page.getByRole("dialog");
  await fenetre.getByRole("button", { name: "Créer" }).click();
  await expect(fenetre.getByLabel("Identifiant")).toHaveAccessibleDescription("Trois caractères au minimum.");
  await fenetre.getByLabel("Rôle").selectOption("expert");
  await verifierAccessibilite(page);
  await fenetre.getByLabel("Identifiant").fill(identifiant);
  await fenetre.getByLabel("Nom affiché").fill(`Nom ${identifiant}`);
  await fenetre.getByLabel("Mot de passe").fill(`mdp-${identifiant}`);
  await fenetre.getByLabel("Spécialité").selectOption({ label: "Cardiologie" });
  await fenetre.getByRole("button", { name: "Créer" }).click();
  const ligne = page.getByRole("row").filter({ hasText: identifiant });
  await expect(ligne).toContainText("Cardiologie");

  await ligne.getByRole("button", { name: /^Modifier/ }).click();
  await fenetre.getByLabel("Rôle").selectOption("apprenant");
  await fenetre.getByRole("button", { name: "Enregistrer" }).click();
  await expect(ligne).toContainText("Apprenant");
  await expect(ligne).not.toContainText("Cardiologie");

  await ligne.getByRole("button", { name: /^Désactiver/ }).click();
  await fenetre.getByRole("button", { name: "Désactiver" }).click();
  await expect(ligne).toContainText("Désactivé");
});

test("ajouter, modifier puis désactiver une spécialité", async ({ page }) => {
  const nom = `Essai ${unique()}`;
  await page.goto("/admin/specialites");
  await page.getByRole("button", { name: "Ajouter une spécialité" }).click();
  const fenetre = page.getByRole("dialog");
  await fenetre.getByLabel("Nom").fill("Cardiologie");
  await fenetre.getByRole("button", { name: "Ajouter" }).click();
  await expect(fenetre.getByLabel("Nom")).toHaveAccessibleDescription("Une spécialité porte déjà ce nom.");
  await fenetre.getByLabel("Nom").fill(nom);
  await fenetre.getByRole("button", { name: "Ajouter" }).click();
  const ligne = page.getByRole("row").filter({ hasText: nom });
  await expect(ligne).toContainText("Active");

  await ligne.getByRole("button", { name: /^Modifier/ }).click();
  await fenetre.getByLabel("Pathologies").fill("Première\nSeconde");
  await fenetre.getByRole("button", { name: "Enregistrer" }).click();
  await expect(ligne).toContainText("Première, Seconde");

  await ligne.getByRole("button", { name: /^Désactiver/ }).click();
  await fenetre.getByRole("button", { name: "Désactiver" }).click();
  await expect(ligne).toContainText("Désactivée");
});

test("lancer une extraction et la suivre jusqu’au bout", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/admin/extractions");
  const bouton = page.getByRole("button", { name: "Lancer une extraction" });
  await expect(bouton).toBeEnabled({ timeout: 30_000 });
  await bouton.click();
  await expect(page.getByText(/Extraction en cours/)).toBeVisible();
  await expect(bouton).toBeDisabled();
  // L'agent passe toutes les dix secondes.
  await expect(page.getByText(/Dernière extraction (réussie|partielle)/)).toBeVisible({ timeout: 30_000 });
  await expect(bouton).toBeEnabled();
  await verifierAccessibilite(page);
});

test("le journal se filtre par action", async ({ page }) => {
  await page.goto("/admin/journal");
  await page.getByLabel("Filtrer par action").selectOption("connexion");
  const actions = page.getByRole("table").locator("tbody tr td:nth-child(4)");
  await expect(actions.first()).toBeVisible();
  await expect.poll(async () => new Set(await actions.allTextContents())).toEqual(new Set(["Connexion"]));
});
