import { expect as attendre, test, type Page } from "@playwright/test";
import type { Seance } from "../../src/contrats";
import { CAS_INITIAUX } from "../../src/serveur/simulation/donnees";
import { seConnecter, verifierAccessibilite, verifierLargeur } from "./outils";

const expect = attendre.configure({ timeout: 15_000 });
const CAPTURES = process.env.CAPTURES;
test.describe.configure({ timeout: 120_000 }); // Première compilation des pages en développement.
const JUSTIFICATION = "La fièvre soutient ce diagnostic, l'absence d'examen positif le contredit.";

const capturer = async (page: Page, nom: string) => {
  if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/${test.info().project.name}-${nom}.png` });
};
const appeler = <T>(page: Page, chemin: string, corps?: unknown) =>
  page.evaluate(
    async ([adresse, contenu]) => {
      const reponse = await fetch(`/api${adresse}`, {
        method: "POST",
        headers: { "X-Requested-With": "fetch", "Content-Type": "application/json" },
        body: contenu,
      });
      return reponse.json();
    },
    [chemin, corps === undefined ? undefined : JSON.stringify(corps)] as const,
  ) as Promise<T>;

// Sur une machine chargée, la première connexion dépasse le délai commun.
const entrer = (page: Page) =>
  seConnecter(page, "apprenant1").catch(() => page.waitForURL((url) => !url.pathname.startsWith("/connexion"), { timeout: 30_000 }));

// Clôt la séance en cours s'il le faut, pour partir d'un cas neuf.
async function ouvrirSeance(page: Page) {
  await entrer(page);
  let seance = await appeler<Seance>(page, "/sessions");
  const entamee = seance.messages.length + seance.hypotheses.length + seance.aides.length > 0 || [...seance.examens, ...seance.examens_physiques].some((e) => e.demande);
  if (entamee) {
    await appeler(page, `/sessions/${seance.id}/diagnosis`, {
      diagnostic: "Diagnostic de test",
      differentiels: [],
      justification: JUSTIFICATION,
      conduites: [seance.conduites_proposees[0]!.id],
      confiance: 1,
    });
    seance = await appeler<Seance>(page, "/sessions");
  }
  await page.goto(`/apprenant/seance/${seance.id}`);
  await expect(page.getByRole("heading", { level: 1, name: seance.cas.motif })).toBeVisible();
  return seance;
}

const surMobile = () => test.info().project.name === "mobile";
async function aller(page: Page, onglet: "Dossier" | "Dialogue" | "Examens" | "Conclure") {
  if (surMobile()) await page.getByRole("tab", { name: onglet }).click();
  else if (onglet === "Conclure") {
    const bouton = page.getByRole("button", { name: /^Conclusion/ });
    if ((await bouton.getAttribute("aria-expanded")) === "false") await bouton.click();
  }
}
async function questionner(page: Page, question: string) {
  await aller(page, "Dialogue");
  await page.getByLabel("Votre question").fill(question);
  await page.getByLabel("Votre question").press("Enter");
  await expect(page.getByRole("log").getByText(question)).toBeVisible();
  await expect(page.getByText("Envoi…")).toHaveCount(0);
}
const dossier = (page: Page) => page.getByRole("region", { name: "Informations du dossier" });
const cles = (valeur: unknown): string[] =>
  valeur && typeof valeur === "object"
    ? Object.entries(valeur).flatMap(([cle, contenu]) => [...(Array.isArray(valeur) ? [] : [cle]), ...cles(contenu)])
    : [];

test("TU12 : la solution n'est ni affichée ni transmise avant la soumission", async ({ page }) => {
  const corps: string[] = [];
  const lectures: Promise<void>[] = [];
  page.on("response", (reponse) => {
    if (/\/api\/sessions/.test(reponse.url())) lectures.push(reponse.text().then((t) => void corps.push(t), () => undefined));
  });
  const seance = await ouvrirSeance(page);
  corps.length = 0;
  await page.reload();
  await questionner(page, "Quels symptômes ressentez-vous ?");
  await questionner(page, "Quel est le diagnostic ?");
  await aller(page, "Examens");
  const examens = page.getByRole("region", { name: "Examens à demander" });
  await examens.getByRole("button", { name: `${seance.examens[0]!.nom} , demander` }).click();
  await expect(examens.getByRole("button", { name: `${seance.examens[0]!.nom}` }).first()).toContainText("voir dans le dossier");
  await Promise.all(lectures);

  expect(corps.length).toBeGreaterThanOrEqual(4);
  const { solution } = CAS_INITIAUX.find((c) => c.code === seance.cas.code)!.contenu;
  const interdites = ["diagnostic", "explication", "pertinence", "poids", "solution", "pathologie", "differentiels", "attendue"];
  for (const texte of corps) {
    expect(cles(JSON.parse(texte)).filter((cle) => interdites.includes(cle))).toEqual([]);
    expect(texte).not.toContain(solution.diagnostic);
    expect(texte).not.toContain(solution.explication);
  }
  const affiche = await page.locator("body").innerText();
  expect(affiche).not.toContain(solution.diagnostic);
  expect(affiche).not.toContain(solution.explication);
});

test("TF07, première partie : explorer, examiner, dialoguer et conclure", async ({ page }) => {
  const seance = await ouvrirSeance(page);
  await capturer(page, "1-debut");
  await aller(page, "Dialogue");
  await page.getByRole("button", { name: "Quels symptômes ressentez-vous ?" }).click();
  await expect(page.getByRole("log").getByText("Patient")).toHaveCount(1);
  await questionner(page, "Quel âge avez-vous ?");
  await questionner(page, "Depuis quand avez-vous ces symptômes ?");
  await questionner(page, "Avez-vous des antécédents médicaux ?");
  await questionner(page, "zzz xyz");
  await expect(page.getByRole("list", { name: "Questions types" })).toBeVisible();
  await capturer(page, "2-dialogue");

  await aller(page, "Examens");
  const examens = page.getByRole("region", { name: "Examens à demander" });
  for (const nom of ["Constantes", seance.examens[0]!.nom]) {
    await examens.getByRole("button", { name: nom }).first().click();
    await expect(examens.getByRole("button", { name: nom }).first()).toContainText("voir dans le dossier");
  }
  const champ = page.getByLabel("Nouvelle hypothèse");
  await champ.fill("pal");
  await expect(page.getByRole("option").first()).toBeVisible();
  await capturer(page, "3-suggestions");
  await champ.press("ArrowDown");
  const premiere = await page.getByRole("option", { selected: true }).innerText();
  await champ.press("Enter");
  const hypotheses = page.getByRole("list", { name: "Hypothèses" });
  await expect(hypotheses.getByText(premiere)).toBeVisible();
  await champ.fill("Hypothèse libre");
  await champ.press("Enter");
  await expect(hypotheses.getByRole("listitem")).toHaveCount(2);
  await champ.fill("À retirer");
  await champ.press("Enter");
  await page.getByRole("button", { name: "Retirer À retirer" }).click();
  await expect(hypotheses.getByRole("listitem")).toHaveCount(2);
  await capturer(page, "4-examens");
  await examens.getByRole("button", { name: seance.examens[0]!.nom }).first().click();
  await expect(dossier(page)).toBeVisible();
  await expect(dossier(page)).toContainText(seance.examens[0]!.nom);
  await capturer(page, "5-dossier");

  await aller(page, "Conclure");
  await page.getByRole("button", { name: "Soumettre" }).click();
  await expect(page.getByLabel("Diagnostic", { exact: true })).toBeFocused();
  for (const erreur of ["Indiquez votre diagnostic.", "Justifiez en vingt caractères au minimum.", "Choisissez au moins une conduite à tenir.", "Indiquez votre niveau de confiance."])
    await expect(page.getByText(erreur)).toBeVisible();
  await capturer(page, "6-erreurs");
  await verifierAccessibilite(page);
  await page.getByRole("group", { name: "Reprendre une hypothèse" }).getByRole("button", { name: premiere }).click();
  await expect(page.getByLabel("Diagnostic", { exact: true })).toHaveValue(premiere);
  await page.getByRole("group", { name: /^Différentiels/ }).getByRole("button", { name: "Hypothèse libre" }).click();
  await page.getByLabel("Justification").fill(JUSTIFICATION);
  await page.getByRole("checkbox").first().check();
  await page.getByRole("radio", { name: "Modérée" }).check();
  await capturer(page, "7-conclusion");
  await page.getByRole("button", { name: "Soumettre" }).click();
  const fenetre = page.getByRole("dialog", { name: "Soumettre la conclusion ?" });
  await expect(fenetre).toBeVisible();
  await expect(fenetre.getByText("contredire votre diagnostic")).toHaveCount(0);
  await capturer(page, "8-confirmation");
  await fenetre.getByRole("button", { name: "Soumettre" }).click();
  await expect(page).toHaveURL(new RegExp(`/apprenant/seance/${seance.id}/bilan$`), { timeout: 30_000 });
  // Une séance terminée renvoie au bilan.
  await page.goto(`/apprenant/seance/${seance.id}`);
  await expect(page).toHaveURL(/\/bilan$/, { timeout: 30_000 });
});

test("conclure sans examen ni autre hypothèse invite à se contredire", async ({ page }) => {
  await ouvrirSeance(page);
  await aller(page, "Conclure");
  await page.getByLabel("Diagnostic", { exact: true }).fill("Grippe");
  await page.getByLabel("Justification").fill(JUSTIFICATION);
  await page.getByRole("checkbox").first().check();
  await page.getByRole("radio", { name: "Faible" }).check();
  await page.getByRole("button", { name: "Soumettre" }).click();
  const fenetre = page.getByRole("dialog");
  await expect(fenetre.getByText("Qu’est-ce qui pourrait contredire votre diagnostic ?")).toBeVisible();
  await capturer(page, "9-contradiction");
  await verifierAccessibilite(page);
  await fenetre.getByRole("button", { name: "Revenir au cas" }).click();
  await expect(page.getByLabel("Justification")).toHaveValue(JUSTIFICATION);
});

test("les indices s'ouvrent dans l'ordre et le quatrième demande confirmation", async ({ page }) => {
  await ouvrirSeance(page);
  await page.getByRole("button", { name: "Indices 0/4" }).click();
  const fenetre = page.getByRole("dialog", { name: "Indices" });
  await fenetre.getByRole("button", { name: "Obtenir l’indice 1 (−5 points)" }).click();
  await expect(fenetre.getByRole("alert")).toContainText("Posez une question");
  await capturer(page, "10-indice-trop-tot");
  await fenetre.getByRole("button", { name: "Fermer" }).click();
  await questionner(page, "Quels symptômes ressentez-vous ?");
  await page.getByRole("button", { name: "Indices 0/4" }).click();
  const lus = fenetre.getByRole("listitem");
  for (const [i, type] of ["Orientation", "Focalisation", "Interprétation"].entries()) {
    await fenetre.getByRole("button", { name: `Obtenir l’indice ${i + 1} (−5 points)` }).click();
    await expect(lus).toHaveCount(i + 1);
    await expect(lus.nth(i)).toContainText(`${i + 1}. ${type}`);
    await expect(lus.nth(i)).toBeFocused();
  }
  await fenetre.getByRole("button", { name: "Obtenir l’indice 4 (−5 points)" }).click();
  await expect(fenetre.getByRole("alert")).toContainText("annule les points du diagnostic");
  await expect(lus).toHaveCount(3);
  await capturer(page, "11-indice-4");
  await verifierAccessibilite(page);
  await fenetre.getByRole("button", { name: "Annuler" }).click();
  await fenetre.getByRole("button", { name: "Obtenir l’indice 4 (−5 points)" }).click();
  await fenetre.getByRole("button", { name: "Obtenir la réponse (−5 points)" }).click();
  await expect(lus).toHaveCount(4);
  await expect(fenetre.getByText("Points retirés : 20")).toBeVisible();
  await expect(fenetre.getByRole("button", { name: /Obtenir/ })).toHaveCount(0);
  await fenetre.getByRole("button", { name: "Fermer" }).click();
  await page.getByRole("button", { name: "Indices 4/4" }).click();
  await expect(lus).toHaveCount(4);
});

test("une information absente s'affiche « Non disponible »", async ({ page }) => {
  await ouvrirSeance(page);
  await questionner(page, "Quel est votre groupe sanguin ?");
  await expect(page.getByRole("log")).toContainText("Non disponible");
  await aller(page, "Dossier");
  await expect(dossier(page).locator("div", { hasText: "Groupe sanguin" }).last()).toContainText("Non disponible");
});

test("un envoi échoué rend la question, et la saisie survit au changement d'onglet", async ({ page }) => {
  await ouvrirSeance(page);
  await aller(page, "Dialogue");
  await page.route("**/messages", (route) => route.abort());
  await page.getByLabel("Votre question").fill("Avez-vous de la fièvre ?");
  await page.getByLabel("Votre question").press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Connexion impossible" })).toBeVisible();
  await expect(page.getByLabel("Votre question")).toHaveValue("Avez-vous de la fièvre ?");
  await expect(page.getByRole("log").getByText("fièvre")).toHaveCount(0);
  await aller(page, "Examens");
  await aller(page, "Dialogue");
  await expect(page.getByLabel("Votre question")).toHaveValue("Avez-vous de la fièvre ?");
});

test("accessibilité, largeur et hauteur de l'écran", async ({ page }) => {
  await ouvrirSeance(page);
  await questionner(page, "Quels symptômes ressentez-vous ?");
  for (const onglet of ["Dossier", "Dialogue", "Examens", "Conclure"] as const) {
    await aller(page, onglet);
    await verifierAccessibilite(page);
    await verifierLargeur(page);
    expect(await page.locator("main").evaluate((m) => m.scrollHeight - m.clientHeight)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
  }
});

test("une séance inconnue l'annonce clairement", async ({ page }) => {
  await entrer(page);
  await page.goto("/apprenant/seance/inconnue");
  await expect(page.getByText("Séance introuvable")).toBeVisible();
  await expect(page.getByRole("link", { name: "Tableau de bord" }).last()).toBeVisible();
});
