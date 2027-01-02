import { describe, expect, it } from "vitest";
import { CorrectionCas } from "@/contrats";
import { ajouterLigne, blocageValidation, changerSource, estModifie, hypotheses, ouvrir, provenanceDe, retirerLigne, saisir, verifier, versCorrection } from "./brouillon";
import { CAS_EXEMPLE as cas } from "./cas-exemple";
import { champsSignalables, libelleChamp } from "./structure";

const depart = ouvrir(cas);
const poids = (b: typeof depart) => b.contenu.solution.indices_cles.map((i) => i.poids);

describe("brouillon d'un cas", () => {
  it("est inchangé à l'ouverture et respecte le contrat", () => {
    expect(estModifie(depart, ouvrir(cas))).toBe(false);
    expect(verifier(depart)).toEqual({});
    const correction = CorrectionCas.parse(versCorrection(depart, 1, ""));
    expect(correction.contenu).toEqual(cas.contenu);
    expect(correction.provenance).toEqual(cas.provenance);
  });

  it("n'envoie leurres et synonymes que si l'API les fournit", () => {
    expect(versCorrection(depart, 1, "")).not.toHaveProperty("conduites_leurres");
    const fourni = ouvrir({ ...cas, conduites_leurres: ["Attendre"], synonymes_diagnostic: [] });
    const b = { ...fourni, conduites_leurres: "Attendre\n\n  Ne rien faire  " };
    expect(estModifie(b, fourni)).toBe(true);
    expect(versCorrection(b, 1, "")).toMatchObject({ conduites_leurres: ["Attendre", "Ne rien faire"], synonymes_diagnostic: [] });
  });

  it("garde les poids après renommage, même par un nom déjà pris en cours de frappe", () => {
    const b = saisir(saisir(depart, "solution.differentiels.1", "Hypothèse A"), "solution.differentiels.1", "Hypothèse A2");
    expect(poids(b).map((p) => p.map((x) => x.valeur))).toEqual(poids(depart).map((p) => p.map((x) => x.valeur)));
    for (const p of poids(b)) expect(p.map((x) => x.hypothese)).toEqual(hypotheses(b.contenu));
  });

  it("retire et ajoute une hypothèse avec ses seuls poids", () => {
    const b = ajouterLigne(retirerLigne(depart, "solution.differentiels", 0), "solution.differentiels");
    expect(poids(b)[0]?.map((x) => x.valeur)).toEqual([3, -2, 1, 0]);
    for (const p of poids(b)) expect(p.map((x) => x.hypothese)).toEqual(hypotheses(b.contenu));
  });

  it("exige une source pour compléter un champ absent, et rétablit l'état d'origine", () => {
    const rempli = saisir(depart, "donnees_personnelles.profession", "Élève");
    expect(Object.keys(verifier(rempli))).toEqual(["donnees_personnelles.profession#source"]);
    expect(verifier(changerSource(rempli, "donnees_personnelles.profession", "Dossier relu"))).toEqual({});
    expect(provenanceDe(rempli, "donnees_personnelles.profession").statut).toBe("ajoute");
    expect(estModifie(saisir(rempli, "donnees_personnelles.profession", ""), depart)).toBe(false);
  });

  it("garde l'ajout d'une ligne pendant qu'elle est vidée puis remplie", () => {
    let b = ajouterLigne(depart, "solution.signes_gravite");
    for (const texte of ["Cyanose", "", "Marbrures"]) b = saisir(b, "solution.signes_gravite.1", texte);
    expect(Object.keys(verifier(b))).toEqual(["solution.signes_gravite.1#source"]);
  });

  it("garde « présent » un champ vidé puis ressaisi", () => {
    const videe = saisir(depart, "symptomes.0.debut", "");
    const b = saisir(videe, "symptomes.0.debut", "il y a 9 jours");
    expect(provenanceDe(videe, "symptomes.0.debut").statut).toBe("absent");
    expect(provenanceDe(b, "symptomes.0.debut").statut).toBe("present");
    expect(verifier(b)).toEqual({});
  });

  it("décale la provenance quand une ligne est retirée", () => {
    const b = retirerLigne(depart, "symptomes", 0);
    expect(b.provenance.some((t) => t.champ === "symptomes.1.debut")).toBe(true);
    expect(b.provenance.some((t) => t.champ === "symptomes.2.debut")).toBe(false);
  });

  it("refuse un doublon, un lien incomplet et une ligne vide", () => {
    let b = saisir(depart, "solution.differentiels.1", "hypothèse b");
    b = saisir(b, "solution.sources.0.lien", "exemple");
    b = ajouterLigne(b, "antecedents_medicaux.allergies");
    expect(Object.keys(verifier(b))).toEqual(
      expect.arrayContaining(["solution.differentiels.1", "solution.sources.0.lien", "antecedents_medicaux.allergies.0.declencheur", "antecedents_medicaux.allergies.0#source"]),
    );
  });

  it("explique pourquoi la validation est bloquée", () => {
    expect(blocageValidation(cas, false)).toContain("2 champs suspects");
    expect(blocageValidation(cas, true)).toContain("Enregistrez");
    expect(blocageValidation({ ...cas, champs_suspects: [] }, false)).toBeNull();
  });

  it("nomme les champs en français", () => {
    expect(libelleChamp("symptomes.2.debut")).toBe("Symptômes, n° 3, Début");
    expect(libelleChamp("mode_de_vie.qualite_eau")).toBe("Mode de vie, Qualité de l’eau");
    expect(libelleChamp("solution.indices_cles.0.libelle")).toBe("Indices clés, n° 1, Indice clé");
    expect(champsSignalables(cas.contenu).flatMap((g) => g.champs).every(([c, l]) => l !== c && !l.includes("undefined"))).toBe(true);
  });
});
