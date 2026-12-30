import { describe, expect, it } from "vitest";
import { CasDetail, Specialite } from "@/contrats";
import { CAS_INITIAUX, DIAGNOSTICS_GENERAUX, SPECIALITES_INITIALES } from "./index";
import { SOURCES } from "./sources";

const ABSENT = Symbol("chemin inconnu");

function lire(racine: unknown, chemin: string): unknown {
  return chemin.split(".").reduce<unknown>((noeud, cle) => {
    if (noeud === null || typeof noeud !== "object" || !Object.hasOwn(noeud, cle)) return ABSENT;
    return (noeud as Record<string, unknown>)[cle];
  }, racine);
}

const estVide = (v: unknown) => v === null || (Array.isArray(v) && v.length === 0);

describe.each(CAS_INITIAUX.map((cas) => [cas.code, cas] as const))("%s", (_code, cas) => {
  const { contenu, provenance } = cas;
  const { solution } = contenu;
  const hypotheses = [solution.diagnostic, ...solution.differentiels];

  it("respecte le contrat", () => {
    const { conduites_leurres, synonymes_diagnostic, ...detail } = cas;
    expect(CasDetail.parse(cas)).toEqual(detail);
    expect(cas.fictif).toBe(true);
    expect(conduites_leurres.length).toBeGreaterThanOrEqual(3);
    expect(synonymes_diagnostic.length).toBeGreaterThan(0);
  });

  it("a une provenance dont les chemins existent et concordent", () => {
    for (const { champ, statut } of provenance) {
      const valeur = lire(champ === "difficulte" ? cas : contenu, champ);
      expect(valeur, champ).not.toBe(ABSENT);
      expect(estVide(valeur), champ).toBe(statut === "absent");
    }
    expect(new Set(provenance.map((p) => p.champ)).size).toBe(provenance.length);
  });

  it("signale les rubriques entièrement absentes", () => {
    expect(cas.rubriques_manquantes.includes("antecedents_familiaux")).toBe(contenu.antecedents_familiaux === null);
    expect(cas.rubriques_manquantes.includes("traitement_en_cours")).toBe(contenu.traitements_en_cours.length === 0);
  });

  it("pèse chaque hypothèse connue une seule fois", () => {
    expect(new Set(hypotheses).size).toBe(hypotheses.length);
    for (const indice of solution.indices_cles) expect(indice.poids.map((p) => p.hypothese)).toEqual(hypotheses);
  });

  it("ne confond ni synonymes et différentiels, ni leurres et conduites", () => {
    expect(cas.synonymes_diagnostic.filter((s) => solution.differentiels.includes(s))).toEqual([]);
    expect(cas.conduites_leurres.filter((c) => solution.conduite_a_tenir.includes(c))).toEqual([]);
  });

  it("ne laisse ni renvoi de source ni balisage", () => {
    expect(JSON.stringify(cas)).not.toMatch(/\[S\d|\*\*|\*[A-Z]/);
  });

  it("donne la réponse au quatrième niveau d'aide seulement", () => {
    const nom = solution.diagnostic.toLowerCase().split(" à ")[0] ?? "";
    expect(solution.aides[3]?.split(".")[0]?.toLowerCase()).toContain(nom);
    expect(solution.aides.slice(0, 3).join(" ").toLowerCase()).not.toContain(nom);
  });

  it("appartient à une spécialité et une pathologie déclarées", () => {
    const specialite = SPECIALITES_INITIALES.find((s) => s.id === cas.specialite_id);
    expect(specialite?.pathologies).toContain(cas.pathologie);
  });

  it("a un historique et des champs suspects cohérents", () => {
    const { historique, champs_suspects } = cas;
    expect(historique.map((h) => h.version)).toEqual(historique.map((_, i) => i + 1));
    expect(historique[0]?.action).toBe("creation");
    expect(historique.at(-1)).toMatchObject({ version: cas.version, date: cas.modifie_le });
    expect(historique.at(-1)?.action === "validation").toBe(cas.statut === "valide");
    expect(historique.map((h) => h.date).sort()).toEqual(historique.map((h) => h.date));
    for (const { date } of historique) expect(date).toMatch(/^2026-12-\d\dT/);
    expect(cas.champs_suspects_restants).toBe(champs_suspects.filter((c) => !c.traite).length);
    for (const { champ, extrait } of champs_suspects) expect(lire(contenu, champ)).toContain(extrait);
    if (cas.statut === "valide") expect(champs_suspects).toEqual([]);
  });
});

describe("ensemble des données", () => {
  it("répartit les statuts et garde des identifiants uniques", () => {
    const valides = CAS_INITIAUX.filter((c) => c.statut === "valide");
    expect(valides.map((c) => c.specialite_id).sort()).toEqual(["cardiologie", "cardiologie", "infectiologie", "infectiologie"]);
    expect(CAS_INITIAUX.filter((c) => c.statut === "a_verifier").map((c) => c.champs_suspects_restants).sort()).toEqual([0, 2]);
    expect(new Set(CAS_INITIAUX.map((c) => c.id)).size).toBe(6);
  });

  it("déclare des spécialités valides", () => {
    for (const s of SPECIALITES_INITIALES) expect(Specialite.parse(s)).toEqual(s);
    expect(SPECIALITES_INITIALES.map((s) => [s.id, s.nombre_cas])).toEqual([["infectiologie", 3], ["cardiologie", 3]]);
  });

  it("liste les diagnostics triés, sans doublon, et les 25 sources", () => {
    expect(new Set(DIAGNOSTICS_GENERAUX).size).toBe(DIAGNOSTICS_GENERAUX.length);
    expect([...DIAGNOSTICS_GENERAUX].sort((a, b) => a.localeCompare(b, "fr"))).toEqual(DIAGNOSTICS_GENERAUX);
    expect(Object.keys(SOURCES)).toHaveLength(25);
  });
});
