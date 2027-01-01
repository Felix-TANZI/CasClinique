import { expect, test, type Page } from "@playwright/test";
import { seConnecter, verifierAccessibilite, verifierLargeur } from "./outils";

// Un essai interrompu laisse une séance ouverte : on la termine pour repartir d'un cas neuf.
const terminerSeanceOuverte = (page: Page) =>
  page.evaluate(async () => {
    const lire = async (chemin: string, corps?: unknown) => {
      const r = await fetch(`/api${chemin}`, {
        method: corps ? "POST" : "GET",
        headers: { "X-Requested-With": "fetch", "Content-Type": "application/json" },
        body: corps ? JSON.stringify(corps) : undefined,
      });
      if (!r.ok) throw new Error(`${chemin} : ${r.status}`);
      return r.json();
    };
    const { seance_en_cours: id } = await lire("/me/progress");
    if (!id) return;
    const { conduites_proposees } = await lire(`/sessions/${id}`);
    await lire(`/sessions/${id}/diagnosis`, {
      diagnostic: "Essai interrompu",
      differentiels: [],
      justification: "Séance laissée ouverte par un essai interrompu.",
      conduites: [conduites_proposees[0].id],
      confiance: 1,
    });
  });

test("l'apprenant résout un cas, du tableau de bord au bilan", async ({ page }) => {
  test.setTimeout(120_000);
  const erreurs: string[] = [];
  page.on("pageerror", (e) => erreurs.push(e.message));
  // Une seule arborescence est affichée : en colonnes sur ordinateur, en onglets sur mobile.
  const zone = async (nom: "Dossier" | "Dialogue" | "Explorer" | "Conclure") => {
    const onglet = page.getByRole("tab", { name: nom });
    if (await onglet.isVisible()) await onglet.click();
    else if (nom === "Conclure") await page.getByRole("button", { name: /Conclure/ }).click();
  };
  const verifier = async () => {
    await verifierAccessibilite(page);
    await verifierLargeur(page);
  };

  await seConnecter(page, "apprenant2");
  await terminerSeanceOuverte(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Tableau de bord" })).toBeVisible();
  const ouvrir = page.getByRole("button", { name: /Commencer le cas|Reprendre la séance/ });
  await expect(ouvrir).toBeVisible();
  await verifier();

  await ouvrir.click();
  await expect(page).toHaveURL(/\/apprenant\/seance\/[\w-]+$/);
  await expect(page.getByRole("heading", { name: /^Cas / })).toBeVisible();

  await zone("Dialogue");
  await page.getByLabel("Votre question").fill("Depuis quand avez-vous ces symptômes ?");
  await page.getByRole("button", { name: "Envoyer" }).click();
  await expect(page.getByLabel("Votre question")).toHaveValue("");
  await expect(page.getByRole("log").getByText("Depuis quand avez-vous ces symptômes ?").last()).toBeVisible();
  await verifier();

  await zone("Explorer");
  await page.getByRole("button", { name: /^Constantes/ }).click();
  await expect(page.getByRole("button", { name: /^Constantes.*déjà demandé/ })).toBeVisible();
  await page.getByLabel("Nouvelle hypothèse").fill("Grippe");
  await page.getByRole("button", { name: "Ajouter", exact: true }).first().click();
  await expect(page.getByRole("button", { name: "Retirer Grippe" })).toBeVisible();
  await page.getByRole("button", { name: "Indice (−5 points)" }).click();
  await expect(page.getByText("1. Orientation")).toBeVisible();
  await expect(page.getByText("−5 points", { exact: true })).toBeVisible();
  await verifier();

  await zone("Dossier");
  await expect(page.getByText(/^Température/)).toBeVisible();

  // Un rechargement ne perd rien de ce qui est enregistré.
  await page.reload();
  await expect(page.getByRole("heading", { name: /^Cas / })).toBeVisible();
  await zone("Explorer");
  await expect(page.getByText("1. Orientation")).toBeVisible();

  await zone("Conclure");
  await page.getByLabel("Diagnostic retenu").fill("Grippe");
  await page.getByLabel("Justification").fill("Fièvre et courbatures d'installation rapide.");
  await page.getByRole("group", { name: "Conduite à tenir" }).getByRole("checkbox").first().check();
  await page.getByLabel("Assez sûr").check();
  await verifier();
  await page.getByRole("button", { name: "Soumettre" }).click();
  await page.getByRole("button", { name: "Terminer et voir le bilan" }).click();

  await expect(page).toHaveURL(/\/bilan$/);
  await expect(page.getByRole("heading", { name: /^Bilan du cas/ })).toBeVisible();
  await expect(page.getByText("1 indice utilisé : −5 points")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Explication et sources" })).toBeVisible();
  await verifier();

  // L'adresse d'une séance terminée mène à son bilan.
  await page.goto(page.url().replace(/\/bilan$/, ""));
  await expect(page).toHaveURL(/\/bilan$/);

  await page.goto("/apprenant/progression");
  await expect(page.getByRole("heading", { name: "Maîtrise par pathologie" })).toBeVisible();
  await verifier();
  expect(erreurs).toEqual([]);
});
