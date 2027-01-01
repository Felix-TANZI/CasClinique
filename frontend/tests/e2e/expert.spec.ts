import { expect, test, type Page } from "@playwright/test";
import { seConnecter, verifierAccessibilite, verifierLargeur } from "./outils";

test.beforeEach(({ page }) => seConnecter(page, "expert.infectio"));

async function ouvrirCas(page: Page) {
  await page.goto("/expert");
  await page.getByLabel("Recherche").fill("INF-002");
  await expect(page.getByRole("link", { name: "INF-001" })).toHaveCount(0);
  await page.getByRole("link", { name: "INF-002" }).click();
  await expect(page.getByRole("heading", { name: "Cas INF-002" })).toBeVisible({ timeout: 30_000 });
}
async function enregistrer(page: Page) {
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await page.getByRole("button", { name: /^Enregistrer la version/ }).click();
  await expect(page.getByText(/^Version \d+ enregistrée\.$/)).toBeVisible();
  await expect(page.getByText("Modifications non enregistrées")).toBeHidden();
}

test("liste : sa seule spécialité, filtres gardés dans l'adresse", async ({ page }) => {
  await expect(page.getByRole("link", { name: "INF-001" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^CAR-/ })).toHaveCount(0);
  await page.getByLabel("Recherche").fill("INF-00");
  await page.getByLabel("Statut").selectOption("valide");
  await expect(page).toHaveURL(/statut=valide/);
  await expect(page.getByRole("link", { name: "INF-002" })).toHaveCount(0);
  await verifierLargeur(page);
  await verifierAccessibilite(page);
});

test("éditeur : corriger, sourcer, relire, rejeter puis reprendre", async ({ page }) => {
  await ouvrirCas(page);
  await verifierLargeur(page);
  await verifierAccessibilite(page);
  const valeur = `Élève ${Date.now() % 100000}`;
  await page.getByLabel("Profession", { exact: true }).fill(valeur);
  await expect(page.getByRole("button", { name: "Valider" })).toBeDisabled();
  await page.getByLabel("Source : Données personnelles, profession").fill("Référentiel de test");
  for (const c of await page.getByRole("checkbox", { name: /^Relu et traité/ }).all()) if (!(await c.isChecked())) await c.check();
  await enregistrer(page);
  await page.reload();
  await expect(page.getByLabel("Profession", { exact: true })).toHaveValue(valeur);
  await expect(page.getByText("Ajouté par Expert infectiologie").first()).toBeVisible();

  for (const onglet of ["Examens", "Solution", "Pédagogie", "Historique"]) {
    await page.getByRole("tab", { name: onglet }).click();
    await verifierLargeur(page);
    await verifierAccessibilite(page);
  }

  await page.getByRole("button", { name: "Rejeter" }).click();
  await page.getByRole("button", { name: "Confirmer le rejet" }).click();
  await expect(page.getByText("Indiquez le motif du rejet.")).toBeVisible();
  await page.getByLabel("Motif du rejet").fill("Essai automatique");
  await page.getByRole("button", { name: "Confirmer le rejet" }).click();
  await expect(page.getByText("Cas rejeté.")).toBeVisible();

  // Une correction remet le cas « À vérifier » : l'essai peut être relancé.
  await page.getByRole("tab", { name: "Dossier" }).click();
  await page.getByLabel("Profession", { exact: true }).fill("");
  await enregistrer(page);
  await expect(page.getByText("À vérifier", { exact: true })).toBeVisible();
});

test("conflit entre deux onglets : la saisie n'est pas perdue", async ({ page, context }) => {
  await ouvrirCas(page);
  const autre = await context.newPage();
  await autre.goto(page.url());
  await autre.getByLabel("État civil", { exact: true }).fill(`Célibataire ${Date.now() % 100000}`);
  await page.getByLabel("Groupe sanguin", { exact: true }).fill("Saisie à garder");
  await enregistrer(autre);
  await page.bringToFront();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await page.getByRole("button", { name: /^Enregistrer la version/ }).click();
  await page.getByRole("button", { name: "Recharger le cas" }).click();
  await page.getByRole("button", { name: "Recharger", exact: true }).click();
  await expect(page.getByText(/Votre saisie avant le rechargement/)).toBeVisible();
  await expect(page.getByText(/Saisie à garder/)).toBeVisible();
  await page.getByLabel("État civil", { exact: true }).fill("");
  await enregistrer(page);
});

test("quitter avec une saisie demande confirmation", async ({ page }) => {
  await ouvrirCas(page);
  await page.getByLabel("Groupe sanguin", { exact: true }).fill("O");
  page.once("dialog", (d) => d.dismiss());
  await page.getByRole("link", { name: "Retour aux cas" }).click();
  await expect(page.getByLabel("Groupe sanguin", { exact: true })).toHaveValue("O");
  page.once("dialog", (d) => d.dismiss());
  await page.evaluate(() => history.back());
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/expert\/cas\//);
  await expect(page.getByLabel("Groupe sanguin", { exact: true })).toHaveValue("O");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("link", { name: "Retour aux cas" }).click();
  await expect(page.getByRole("heading", { name: "Cas de votre spécialité" })).toBeVisible();
});

test("incohérence : signalée puis suivie", async ({ page }) => {
  await ouvrirCas(page);
  const description = `Essai automatique ${Date.now()}`;
  await page.getByRole("button", { name: "Signaler" }).click();
  await page.getByRole("button", { name: "Envoyer à COMPUCLINIC" }).click();
  await expect(page.getByText("Choisissez un champ.")).toBeVisible();
  await page.getByLabel("Champ concerné").selectOption("motif");
  await page.getByLabel("Description").fill(description);
  await page.getByRole("button", { name: "Envoyer à COMPUCLINIC" }).click();
  await page.goto("/expert/incoherences");
  await expect(page.getByText(description)).toBeVisible();
  await verifierLargeur(page);
  await verifierAccessibilite(page);
});

test("exports : JSON et CSV", async ({ page }) => {
  await page.goto("/expert/exports");
  await expect(page.getByText(/cas à exporter\./)).toBeVisible();
  for (const [nom, extension] of [["Exporter en JSON", ".json"], ["Exporter en CSV", ".csv"]] as const) {
    const [fichier] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: nom }).click()]);
    expect(fichier.suggestedFilename()).toContain(extension);
  }
  await verifierLargeur(page);
  await verifierAccessibilite(page);
});

test("ouvrir un cas juste après la frappe n'est pas annulé", async ({ page }) => {
  await page.goto("/expert");
  const lien = page.getByRole("link", { name: "INF-002" });
  await lien.waitFor();
  await page.getByLabel("Recherche").fill("INF");
  await lien.click();
  await expect(page.getByRole("heading", { name: "Cas INF-002" })).toBeVisible();
});
