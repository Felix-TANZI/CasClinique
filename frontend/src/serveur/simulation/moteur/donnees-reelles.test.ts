// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import type { Bilan, Seance } from "@/contrats";
import { CAS_INITIAUX, DIAGNOSTICS_GENERAUX, SPECIALITES_INITIALES } from "../donnees";
import { classer } from "./bareme";
import { rubriquesManquantes } from "./dossier";
import { banc, ouvrir } from "./factices";
import { signesPresents } from "./gravite";
import { masquerDiagnostic } from "./masque";
import { normaliser } from "./texte";

const seulement = (code: string) => ({
  cas: CAS_INITIAUX.filter((c) => c.code === code).map((c) => ({ ...c, statut: "valide" as const })),
  specialites: SPECIALITES_INITIALES,
  diagnostics: DIAGNOSTICS_GENERAUX,
});

describe.each(CAS_INITIAUX.map((c) => [c.code, c] as const))("cas livré %s", (code, cas) => {
  let client: Awaited<ReturnType<Awaited<ReturnType<typeof banc>>["client"]>>;
  beforeEach(async () => {
    client = await (await banc(seulement(code))).client("apprenant1");
  });

  it("accepte son diagnostic et ses différentiels dans la liste générale", () => {
    const { diagnostic, differentiels } = cas.contenu.solution;
    expect(DIAGNOSTICS_GENERAUX.filter((d) => classer(d, cas) === "exact").length).toBeGreaterThan(0);
    expect(classer(diagnostic, cas)).toBe("exact");
    for (const s of cas.synonymes_diagnostic) expect(classer(s, cas)).toBe("exact");
    for (const d of differentiels) expect(classer(d, cas)).toBe("differentiel");
  });

  it("calcule les mêmes rubriques manquantes que les données", () => {
    expect(rubriquesManquantes(cas.contenu)).toEqual(cas.rubriques_manquantes);
  });

  it("ouvre une séance qui ne nomme pas le diagnostic", async () => {
    const s = await ouvrir(client);
    const texte = normaliser(JSON.stringify(s));
    for (const nom of [cas.contenu.solution.diagnostic, cas.pathologie, ...cas.synonymes_diagnostic]) {
      expect(texte).not.toContain(normaliser(nom));
    }
  });

  it("donne 100 à la réponse de référence, sans erreur relevée", async () => {
    const s = await ouvrir(client);
    const agir = (type: string, cible: string) => client.poster(`/sessions/${s.id}/actions`, { type, cible });
    for (const e of s.examens_physiques) await agir("examen_physique", e.id);
    const examens = cas.contenu.examens_complementaires.filter((e) => e.pertinence === "indispensable").map((e) => e.nom);
    for (const e of s.examens.filter((x) => examens.includes(x.nom))) await agir("examen", e.id);
    const r = await client.poster(`/sessions/${s.id}/messages`, { texte: "Quels sont vos symptômes ?" });
    expect((r.corps as Seance).decouvertes.filter((d) => d.rubrique === "symptomes")).toHaveLength(cas.contenu.symptomes.length);
    const { diagnostic, differentiels, conduite_a_tenir } = cas.contenu.solution;
    const attendues = conduite_a_tenir.map((c) => masquerDiagnostic(c, cas));
    const bilan = (
      await client.poster(`/sessions/${s.id}/diagnosis`, {
        diagnostic,
        differentiels,
        justification: "Arguments réunis au fil de la séance.",
        conduites: s.conduites_proposees.filter((c) => attendues.includes(c.libelle)).map((c) => c.id),
        confiance: 4,
      })
    ).corps as Bilan;
    expect(bilan.score).toBe(100);
    expect(bilan.erreurs).toEqual([]);
  });
});

it("relève les signes de gravité présents, et aucun dans les formes simples", () => {
  const signes = Object.fromEntries(CAS_INITIAUX.map((c) => [c.code, signesPresents(c).map((s) => s.signe)]));
  expect(signes["INF-001"]).toEqual([]);
  expect(signes["INF-002"]).toEqual([]);
  expect(signes["CAR-002"]).toEqual([]);
  expect(signes["INF-003"]).toEqual(expect.arrayContaining(["Trouble de la conscience"]));
  expect(signes["CAR-003"]).toEqual(expect.arrayContaining(["Convulsion"]));
});
