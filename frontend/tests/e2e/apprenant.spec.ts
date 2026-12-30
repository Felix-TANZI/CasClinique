import { expect as verifier, test, type Page } from "@playwright/test";
import { Bilan, Progression, Seance } from "../../src/contrats";
import { verifierAccessibilite, verifierLargeur } from "./outils";

// Le serveur de développement compile à la demande : délais élargis.
const expect = verifier.configure({ timeout: 30_000 });
test.describe.configure({ timeout: 150_000 });

const DOSSIER = process.env.CAPTURES;

async function ecrire(page: Page, chemin: string, corps?: unknown) {
  const reponse = await page.request.post(`/api${chemin}`, {
    headers: { Origin: new URL(test.info().project.use.baseURL!).origin, "X-Requested-With": "fetch" },
    ...(corps !== undefined && { data: corps }),
  });
  expect(reponse.ok(), `${chemin} : ${reponse.status()}`).toBe(true);
  return reponse.json();
}
const lireProgression = async (page: Page) =>
  Progression.parse(await (await page.request.get("/api/me/progress")).json());

// Échec voulu : diagnostic hors sujet, une seule conduite, une aide ; examens au choix.
async function echouer(page: Page, avecExamens = false) {
  const seance = Seance.parse(await ecrire(page, "/sessions"));
  await ecrire(page, `/sessions/${seance.id}/actions`, { type: "ajouter_hypothese", cible: "Entorse de la cheville" });
  for (const { id } of avecExamens ? seance.examens : [])
    await ecrire(page, `/sessions/${seance.id}/actions`, { type: "examen", cible: id });
  if (!seance.aides.length) await ecrire(page, `/sessions/${seance.id}/hints`);
  return Bilan.parse(
    await ecrire(page, `/sessions/${seance.id}/diagnosis`, {
      diagnostic: "Entorse de la cheville",
      differentiels: [],
      justification: "Réponse volontairement fausse pour le parcours TF08.",
      conduites: [seance.conduites_proposees[0]!.id],
      confiance: 4,
    }),
  );
}

async function controler(page: Page, nom: string) {
  await verifierLargeur(page);
  await verifierAccessibilite(page);
  if (!DOSSIER) return;
  const taille = page.viewportSize()!;
  const hauteur = await page.locator("main").evaluate((m) => m.scrollHeight + 120);
  await page.setViewportSize({ ...taille, height: Math.max(taille.height, hauteur) });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${DOSSIER}/${test.info().project.name}-${nom}.png` });
  await page.setViewportSize(taille);
}

// Première compilation des pages hors des délais des vérifications.
test.beforeAll(async ({ request }) => {
  test.setTimeout(240_000);
  for (const chemin of ["/api/me", "/connexion", "/apprenant", "/apprenant/progression", "/apprenant/seance/x", "/apprenant/seance/x/bilan"])
    await request.get(chemin, { maxRedirects: 0, timeout: 120_000 });
});

let anomalies: string[];
test.beforeEach(async ({ page }) => {
  anomalies = [];
  page.on("console", (m) => m.type() === "error" && anomalies.push(m.text()));
  page.on("pageerror", (e) => anomalies.push(e.message));
  // La connexion par l'écran est couverte par son propre parcours.
  await ecrire(page, "/auth/login", { identifiant: "apprenant2", mot_de_passe: process.env.SIMULATION_MOT_DE_PASSE });
  await page.goto("/apprenant");
});
test.afterEach(() => expect(anomalies).toEqual([]));

test("TF08 : l'apprenant échoue, la lacune est enregistrée et un nouveau cas s'ouvre", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Tableau de bord" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Maîtrise par compétence" })).toBeVisible();
  await controler(page, "1-accueil-avant");
  const avant = await lireProgression(page);
  const bilan = await echouer(page);
  expect(bilan.classement).toBe("faux");
  expect(bilan.points_retires).toBeGreaterThanOrEqual(5);

  await page.goto(`/apprenant/seance/${bilan.seance_id}/bilan`);
  await expect(page.getByRole("heading", { name: `Bilan du cas ${bilan.cas_code}` })).toBeVisible();
  await expect(page.getByText("Faux", { exact: true })).toBeVisible();
  await expect(page.getByText("Conclusion prématurée")).toBeVisible();
  await expect(page.getByText(`−${bilan.points_retires}`, { exact: true })).toBeVisible();
  await controler(page, "2-bilan");

  const apres = await lireProgression(page);
  expect(apres.historique).toHaveLength(avant.historique.length + 1);
  expect(apres.historique[0]!.seance_id).toBe(bilan.seance_id);
  const compte = (p: Progression) => p.erreurs.find((e) => e.type === "conclusion_prematuree")?.nombre ?? 0;
  expect(compte(apres)).toBe(compte(avant) + 1);
  const raisonnement = (p: Progression) => p.competences.find((c) => c.competence === "raisonnement")!;
  expect(raisonnement(apres).observations).toBe(raisonnement(avant).observations + 1);

  await page.getByRole("button", { name: "Cas suivant" }).click();
  await expect(page).toHaveURL(/\/apprenant\/seance\/[^/]+$/);
  expect(page.url()).not.toContain(bilan.seance_id);

  await page.goto("/apprenant");
  await expect(page.getByRole("link", { name: "Reprendre la séance" })).toBeVisible();
  await expect(page.locator(`a[href="/apprenant/seance/${bilan.seance_id}/bilan"]`)).toBeVisible();
  await controler(page, "3-accueil-apres");
});

test("la balance se lit au clavier, pour chaque hypothèse et en tableau", async ({ page }) => {
  const { seance_id, reference } = await echouer(page);
  await page.goto(`/apprenant/seance/${seance_id}/bilan`);
  const autre = reference.differentiels[0]!;
  await page.getByRole("radio").first().focus();
  await page.keyboard.press("ArrowDown");
  const liste = page.getByRole("list", { name: `Indices pesés pour ${autre}` });
  await expect(liste.getByRole("listitem")).toHaveCount(reference.indices_cles.length);
  await controler(page, "4-balance-differentiel");
  await page.getByRole("button", { name: "Voir en tableau" }).click();
  await expect(page.getByRole("table")).toBeVisible();
  await controler(page, "5-balance-tableau");
});

test("la progression montre la matrice, les scores et les erreurs", async ({ page }) => {
  await echouer(page);
  await echouer(page, true);
  const { historique } = await lireProgression(page);
  await page.goto("/apprenant/progression");
  await expect(page.getByText("Estimation, pas une note")).toBeVisible();
  await expect(page.locator(".recharts-line-dot")).toHaveCount(historique.length);
  await controler(page, "6-progression");
  await page.getByRole("button", { name: "Voir en tableau" }).click();
  await expect(page.getByRole("table", { name: "Score de chaque cas" })).toBeVisible();
});
