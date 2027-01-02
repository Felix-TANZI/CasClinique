import { readFile } from "node:fs/promises";
import { expect as attendre, test, type Page } from "@playwright/test";
import { CasDetail, PageCas } from "../../src/contrats";
import { seConnecter as ouvrirSession, verifierAccessibilite, verifierLargeur } from "./outils";

// Le serveur de développement compile à la demande : délais élargis.
const expect = attendre.configure({ timeout: 45_000 });
test.describe.configure({ timeout: 240_000 });

const seConnecter = async (page: Page, compte: "expert.infectio" | "expert.cardio") => {
  await ouvrirSession(page, compte).catch(() => page.waitForURL(/\/expert/, { timeout: 30_000 }));
};
const DOSSIER = process.env.CAPTURES;
const capturer = async (page: Page, nom: string) => {
  if (DOSSIER) await page.screenshot({ path: `${DOSSIER}/${test.info().project.name}-${nom}.png` });
};
const CAS = "/expert/cas/cas-inf-002";

let anomalies: string[] = [];
test.beforeEach(({ page }) => {
  anomalies = [];
  page.on("console", (m) => {
    if (m.type() === "error" && !/status of 4\d\d/.test(m.text())) anomalies.push(m.text());
  });
  page.on("pageerror", (e) => anomalies.push(e.message));
});
test.afterEach(() => expect(anomalies).toEqual([]));

const lireCas = (page: Page, id = "cas-inf-002") =>
  page.evaluate(async (i) => (await fetch(`/api/cases/${i}`)).json(), id).then((c) => CasDetail.parse(c));

// Une autre session enregistre le même cas : la version de l'écran devient périmée.
const corrigerAilleurs = async (page: Page) => {
  const { version, pathologie, difficulte, contenu, provenance } = await lireCas(page);
  const corps = { version, pathologie, difficulte, contenu, provenance, champs_suspects_traites: [], commentaire: "Correction parallèle" };
  const statut = await page.evaluate(
    async (c) =>
      (await fetch("/api/cases/cas-inf-002", { method: "PATCH", headers: { "Content-Type": "application/json", "X-Requested-With": "fetch" }, body: JSON.stringify(c) })).status,
    corps,
  );
  expect(statut).toBe(200);
};

// Les champs suspects traités le restent côté serveur : la réponse lue les remet à relire.
const remettreSuspects = (page: Page) =>
  page.route("**/api/cases/cas-inf-002", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const reponse = await route.fetch();
    const cas = CasDetail.parse(await reponse.json());
    const champs_suspects = cas.champs_suspects.map((c) => ({ ...c, traite: false }));
    await route.fulfill({ response: reponse, json: { ...cas, statut: "a_verifier", champs_suspects, champs_suspects_restants: champs_suspects.length } });
  });

const ouvrirCas = async (page: Page) => {
  await page.goto(CAS);
  await expect(page.getByRole("heading", { name: "INF-002", level: 1 })).toBeVisible();
};
const verifierCadre = async (page: Page) => {
  await verifierLargeur(page);
  expect(await page.locator("main").evaluate((m) => m.scrollWidth - m.clientWidth)).toBe(0);
};
const rubrique = async (page: Page, nom: string) => {
  const liste = page.getByLabel("Rubrique", { exact: true });
  if (await liste.isVisible()) {
    const valeur = await liste.locator("option", { hasText: nom }).getAttribute("value");
    await liste.selectOption(valeur);
  } else await page.getByRole("navigation", { name: "Rubriques du cas" }).getByRole("button", { name: nom }).click();
};
const bouton = (page: Page, nom: string) => page.getByRole("button", { name: nom, exact: true });

test("TF03 : la liste filtre les cas de la spécialité et garde l'adresse", async ({ page }) => {
  await seConnecter(page, "expert.infectio");
  await expect(page.getByLabel("Statut")).toHaveValue("a_verifier");
  await capturer(page, "liste-a-verifier");
  await page.getByLabel("Statut").selectOption("tous");
  await expect(page).toHaveURL(/statut=tous/);
  await expect(page.getByRole("link", { name: /INF-001/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /CAR-/ })).toHaveCount(0);
  await capturer(page, "liste-tous");
  await verifierAccessibilite(page);
  await verifierCadre(page);

  await page.getByLabel("Rechercher").fill("typhoide");
  await expect(page).toHaveURL(/recherche=typhoide/);
  await expect(page.getByRole("link", { name: /INF-001/ })).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("Rechercher")).toHaveValue("typhoide");
  await page.getByRole("link", { name: /INF-002/ }).click();
  await page.getByRole("link", { name: "Retour à la liste" }).click();
  await expect(page).toHaveURL(/recherche=typhoide/);

  await page.getByLabel("Rechercher").fill("zzzz");
  await expect(page.getByText("Aucun cas ne correspond")).toBeVisible();
  await capturer(page, "liste-vide");
  await bouton(page, "Afficher tous les cas").click();
  await expect(page.getByRole("link", { name: /INF-001/ })).toBeVisible();
});

test("TF03 : les champs suspects bloquent la validation jusqu'à la relecture", async ({ page }) => {
  await seConnecter(page, "expert.infectio");
  await remettreSuspects(page);
  await ouvrirCas(page);
  await expect(bouton(page, "Valider")).toBeDisabled();
  await expect(page.getByText("Validation impossible : 2 champs suspects à traiter.")).toBeVisible();
  await capturer(page, "cas-suspects");
  await verifierAccessibilite(page);

  const suspect = page.getByRole("article", { name: "Mode de vie, Qualité de l’eau" });
  await suspect.getByRole("button", { name: "Aller au champ" }).click();
  await expect(page.getByRole("textbox", { name: "Qualité de l’eau" })).toBeFocused();
  await capturer(page, "cas-suspect-champ");
  await suspect.getByLabel("Traité après relecture").check();
  await expect(page.getByText("1 à relire", { exact: true })).toBeVisible();
  await expect(bouton(page, "Valider")).toBeDisabled();
  await expect(bouton(page, "Enregistrer")).toBeEnabled();
});

test("TF04 : l'expert filtre, corrige, valide, puis une correction remet le cas à vérifier", async ({ page }) => {
  await seConnecter(page, "expert.infectio");
  await page.goto("/expert?statut=tous&recherche=INF-002");
  await page.getByRole("link", { name: /INF-002/ }).click();
  await expect(page.getByRole("heading", { name: "INF-002", level: 1 })).toBeVisible();
  const motif = page.getByLabel("Motif", { exact: true });
  const depart = "Fièvre depuis 10 jours, douleurs abdominales";
  const corrige = `Fièvre depuis 10 jours, contrôle ${Date.now()}`;
  await motif.fill(corrige);
  for (const c of await page.getByLabel("Traité après relecture").all()) await c.check();
  await page.getByLabel("Commentaire de la correction").fill("Relecture du motif");
  await capturer(page, "cas-modifie");
  await bouton(page, "Enregistrer").click();
  await expect(page.getByText("Modifications enregistrées.")).toBeVisible();
  await expect(page.getByText("À vérifier", { exact: true })).toBeVisible();
  await expect(page.getByText("Relecture du motif").filter({ visible: true }).first()).toBeVisible();

  await bouton(page, "Valider").click();
  await expect(page.getByText("Cas validé.")).toBeVisible();
  await expect(page.getByText("Ce cas est déjà validé.")).toBeVisible();
  expect((await lireCas(page)).statut).toBe("valide");

  // Remise en état, qui vérifie aussi l'avertissement.
  await motif.fill(depart);
  await expect(page.getByText(/Enregistrer remettra ce cas « À vérifier »/)).toBeVisible();
  await capturer(page, "cas-valide-modifie");
  await bouton(page, "Enregistrer").click();
  await expect(page.getByText("À vérifier", { exact: true })).toBeVisible();
  expect(await lireCas(page)).toMatchObject({ statut: "a_verifier", motif: depart });
});

test("compléter un champ absent exige une source, puis affiche l'auteur", async ({ page }) => {
  await seConnecter(page, "expert.infectio");
  await ouvrirCas(page);
  const profession = page.getByLabel("Profession", { exact: true });
  await profession.fill("Élève");
  await bouton(page, "Enregistrer").click();
  await expect(page.getByText("Une information ajoutée exige une source médicale.")).toBeVisible();
  const source = page.getByLabel("Source médicale de l’ajout, Données personnelles, Profession");
  await expect(source).toBeFocused();
  await capturer(page, "cas-source-exigee");
  await source.fill("Dossier de consultation relu");
  await bouton(page, "Enregistrer").click();
  await expect(page.getByText("Modifications enregistrées.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Dossier de consultation relu\. Modifier la source/ })).toBeVisible();
  const { provenance } = await lireCas(page);
  const trace = provenance.find((p) => p.champ === "donnees_personnelles.profession");
  expect(trace).toMatchObject({ statut: "ajoute", source: "Dossier de consultation relu" });
  expect(trace?.auteur).toBeTruthy();
  await profession.fill("");
  await bouton(page, "Enregistrer").click();
  await expect.poll(async () => (await lireCas(page)).contenu.donnees_personnelles.profession).toBeNull();
});

test("les poids restent cohérents après renommage, ajout et retrait d'une hypothèse", async ({ page }) => {
  await seConnecter(page, "expert.infectio");
  await ouvrirCas(page);
  const avant = (await lireCas(page)).contenu.solution;
  const nom = avant.differentiels[1] ?? "";
  const ajout = `Brucellose ${Date.now()}`;
  await rubrique(page, "Diagnostic et indices clés");
  await capturer(page, "cas-diagnostic");
  await verifierAccessibilite(page);
  await verifierCadre(page);
  await page.getByRole("textbox", { name: "Différentiel n° 2" }).fill(`${nom} ictérique`);
  await bouton(page, "Ajouter un différentiel").click();
  await page.getByRole("textbox", { name: `Différentiel n° ${avant.differentiels.length + 1}` }).fill(ajout);
  await page.getByLabel("Source médicale de l’ajout").fill("Recommandations relues");
  await page.getByLabel(`Poids de l’indice n° 1 pour ${ajout}`).selectOption("-2");
  await page.getByLabel(`Poids de l’indice n° 1 pour ${ajout}`).scrollIntoViewIfNeeded();
  await capturer(page, "cas-poids");
  expect(await page.evaluate(() => document.documentElement.scrollTop)).toBe(0);
  await bouton(page, "Enregistrer").click();
  await expect(page.getByText("Modifications enregistrées.")).toBeVisible();

  const { solution } = (await lireCas(page)).contenu;
  for (const [i, indice] of solution.indices_cles.entries()) {
    expect(indice.poids.map((p) => p.hypothese)).toEqual([solution.diagnostic, ...solution.differentiels]);
    expect(indice.poids.slice(0, -1).map((p) => p.valeur)).toEqual(avant.indices_cles[i]?.poids.map((p) => p.valeur));
    expect(indice.poids.at(-1)?.valeur).toBe(i === 0 ? -2 : 0);
  }
  await page.getByRole("textbox", { name: "Différentiel n° 2" }).fill(nom);
  await bouton(page, `Supprimer différentiel n° ${solution.differentiels.length}`).click();
  await bouton(page, "Enregistrer").click();
  await expect.poll(async () => (await lireCas(page)).contenu.solution).toEqual(avant);
});

test("une version périmée est expliquée et la saisie reste jusqu'au choix", async ({ page }) => {
  await seConnecter(page, "expert.infectio");
  await ouvrirCas(page);
  const motif = page.getByLabel("Motif", { exact: true });
  const depart = await motif.inputValue();
  await motif.fill("Saisie à ne pas perdre");
  await corrigerAilleurs(page);
  await bouton(page, "Enregistrer").click();
  const fenetre = page.getByRole("dialog", { name: "Le cas a changé entre-temps" });
  await expect(fenetre).toContainText("Motif de consultation");
  await expect(fenetre.getByRole("button", { name: "Fermer" })).not.toBeFocused();
  await capturer(page, "cas-conflit");
  await verifierAccessibilite(page);
  await bouton(page, "Garder ma saisie").click();
  await expect(motif).toHaveValue("Saisie à ne pas perdre");
  await bouton(page, "Enregistrer").click();
  await bouton(page, "Recharger le cas").click();
  await expect(motif).toHaveValue(depart);
});

test("quitter avec une saisie non enregistrée demande confirmation", async ({ page }) => {
  await seConnecter(page, "expert.infectio");
  await page.goto("/expert?statut=tous");
  await page.getByRole("link", { name: /INF-002/ }).click();
  const motif = page.getByLabel("Motif", { exact: true });
  await motif.fill("Saisie en cours");
  await page.getByRole("link", { name: "Exports" }).click();
  const fenetre = page.getByRole("dialog", { name: "Quitter sans enregistrer ?" });
  await expect(fenetre).toBeVisible();
  await expect(fenetre.getByRole("button", { name: "Fermer" })).not.toBeFocused();
  await capturer(page, "cas-quitter");
  await bouton(page, "Continuer la saisie").click();
  await page.goBack();
  await expect(fenetre).toBeVisible();
  await bouton(page, "Continuer la saisie").click();
  await expect(motif).toHaveValue("Saisie en cours");
  await page.goBack();
  await fenetre.getByRole("button", { name: "Quitter" }).click();
  await expect(page).toHaveURL(/\/expert\?statut=tous$/);
});

test("rejeter exige un motif", async ({ page }) => {
  await seConnecter(page, "expert.infectio");
  await ouvrirCas(page);
  await bouton(page, "Rejeter").click();
  const fenetre = page.getByRole("dialog", { name: "Rejeter le cas" });
  await expect(fenetre.getByLabel("Motif du rejet")).toBeFocused();
  await fenetre.getByRole("button", { name: "Rejeter" }).click();
  await expect(fenetre.getByText("Indiquez le motif du rejet.")).toBeVisible();
  await capturer(page, "cas-rejet");
  await fenetre.getByLabel("Motif du rejet").fill("Dossier trop incomplet");
  await fenetre.getByRole("button", { name: "Rejeter" }).click();
  await expect(page.getByText("Cas rejeté.")).toBeVisible();
  expect((await lireCas(page)).statut).toBe("rejete");
  await corrigerAilleurs(page);
});

test("TF05 : une incohérence signalée est suivie jusqu'à sa réponse", async ({ page }) => {
  const description = `Durée de la fièvre à confirmer, contrôle ${Date.now()}`;
  await seConnecter(page, "expert.infectio");
  await ouvrirCas(page);
  await bouton(page, "Signaler une incohérence").click();
  const fenetre = page.getByRole("dialog", { name: "Signaler une incohérence" });
  await expect(fenetre.getByLabel("Champ concerné")).toBeFocused();
  await fenetre.getByRole("button", { name: "Signaler" }).click();
  await expect(fenetre.getByText("Choisissez un champ.")).toBeVisible();
  await capturer(page, "cas-signaler");
  await fenetre.getByLabel("Champ concerné").selectOption("symptomes.0");
  await fenetre.getByLabel("Description").fill(description);
  await fenetre.getByRole("button", { name: "Signaler" }).click();
  await expect(page.getByText("Incohérence signalée.")).toBeVisible();

  await page.goto("/expert/incoherences");
  const ligne = page.locator("tr:visible, li:visible", { hasText: description }).first();
  await expect(ligne).toContainText("Signalée");
  await expect(ligne).toContainText("En attente");
  await expect(ligne.getByText("En attente")).toHaveCount(0, { timeout: 45_000 });
  await expect(ligne).toContainText(/Réponse (simulée|fictive)/);
  await capturer(page, "incoherences");
  await verifierAccessibilite(page);
  await verifierCadre(page);
  await ligne.getByRole("link", { name: "INF-002" }).click();
  await expect(page.getByRole("heading", { name: "INF-002", level: 1 })).toBeVisible();
});

test("TF06 : les exports JSON et CSV se téléchargent", async ({ page }) => {
  await seConnecter(page, "expert.infectio");
  await page.goto("/expert/exports");
  await expect(page.getByText(/cas concernés?$/)).toBeVisible();
  await capturer(page, "exports");
  await verifierAccessibilite(page);
  await verifierCadre(page);
  await page.getByLabel("Statut").selectOption("");
  const total = await page.evaluate(async () => (await fetch("/api/cases?anonymise=oui")).json()).then((p) => PageCas.parse(p).total);
  await expect(page.getByText(new RegExp(`^${total} cas concernés?$`))).toBeVisible();
  await capturer(page, "exports-tous");
  for (const format of ["csv", "json"] as const) {
    await page.getByLabel("Format").selectOption(format);
    const attente = page.waitForEvent("download");
    await page.getByRole("link", { name: "Télécharger" }).click();
    const fichier = await attente;
    expect(fichier.suggestedFilename()).toMatch(new RegExp(`^cas-cliniques-.*\\.${format}$`));
    const texte = await readFile(await fichier.path(), "utf8");
    if (format === "json") expect(CasDetail.array().parse(JSON.parse(texte))).toHaveLength(total);
    else expect(texte).toContain('"INF-001"');
    expect(texte).not.toContain("CAR-00");
  }
});

test("TU11 : un cas d'une autre spécialité est refusé", async ({ page }) => {
  await seConnecter(page, "expert.cardio");
  await page.goto(CAS);
  await expect(page.locator("main").getByRole("alert")).toBeVisible();
  await expect(page.getByLabel("Motif", { exact: true })).toHaveCount(0);
  await capturer(page, "cas-refuse");
  await page.getByRole("link", { name: "Retour à la liste" }).click();
  await page.getByLabel("Statut").selectOption("tous");
  await expect(page.getByRole("link", { name: /CAR-003/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /INF-/ })).toHaveCount(0);
});

test("toutes les rubriques sont accessibles et tiennent dans l'écran", async ({ page }) => {
  await seConnecter(page, "expert.infectio");
  await ouvrirCas(page);
  const noms = ["Symptômes", "Antécédents médicaux", "Mode de vie", "Constantes", "Examens complémentaires", "Conduite et gravité", "Explication et sources"];
  for (const [i, nom] of noms.entries()) {
    await rubrique(page, nom);
    await expect(page.getByRole("heading", { name: nom, exact: true, level: 2 })).toBeVisible();
    await verifierAccessibilite(page);
    await verifierCadre(page);
    await capturer(page, `rubrique-${i + 1}`);
  }
});
