import { describe, expect, it } from "vitest";
import { CasDetail, CorrectionCas } from "@/contrats";
// eslint-disable-next-line no-restricted-imports -- Données fictives, pour les tests seulement.
import { CAS_INITIAUX } from "@/serveur/simulation/donnees";
import * as m from "./modele";

const source = CAS_INITIAUX.find((c) => c.code === "INF-002")!;
const cas = CasDetail.parse({ ...source, conduites_leurres: ["Ne rien faire."], synonymes_diagnostic: ["Typhoïde"] });
const depart = m.ouvrir(cas);
const origine = (b: m.Brouillon, champ: string) => m.composer(b).provenance.find((p) => p.champ === champ);

describe("brouillon d'un cas", () => {
  it("rend le cas à l'identique quand rien n'a changé", () => {
    const c = m.composer(depart);
    expect(c.contenu).toEqual(cas.contenu);
    expect(c.provenance).toEqual(cas.provenance);
    expect(m.controler(c)).toEqual([]);
    expect(CorrectionCas.safeParse(c).success).toBe(true);
  });

  it("met à null un texte vidé, sauf s'il est obligatoire", () => {
    let b = m.modifier(depart, "donnees_personnelles.age", "");
    b = m.modifier(b, "solution.explication", "   ");
    const { contenu } = m.composer(b);
    expect(contenu.donnees_personnelles.age).toBeNull();
    expect(contenu.solution.explication).toBe("");
    expect(origine(b, "donnees_personnelles.age")).toMatchObject({ statut: "absent", source: null });
  });

  it("note un ajout avec sa source, sans se déclarer auteur", () => {
    let b = m.modifier(depart, "donnees_personnelles.profession", "Élève");
    expect(m.sansSource(b)).toEqual(["donnees_personnelles.profession"]);
    b = m.indiquerSource(b, "donnees_personnelles.profession", " OMS ");
    expect(origine(b, "donnees_personnelles.profession")).toEqual({ champ: "donnees_personnelles.profession", statut: "ajoute", auteur: null, source: "OMS" });
    expect(m.sansSource(b)).toEqual([]);
  });

  it("n'attribue rien à l'expert si la valeur revient à celle de départ", () => {
    let b = m.modifier(depart, "solution.conduite_a_tenir.0", "x");
    expect(m.estModifie(depart, b)).toBe(true);
    b = m.modifier(b, "solution.conduite_a_tenir.0", cas.contenu.solution.conduite_a_tenir[0]!);
    expect(m.estModifie(depart, b)).toBe(false);
    expect(origine(b, "solution.conduite_a_tenir.0")?.auteur).toBe("Équipe pédagogique");
  });

  it("décale la provenance quand un élément est retiré", () => {
    const b = m.retirer(depart, "solution.conduite_a_tenir", 0);
    const avant = (n: number) => depart.provenance.find((p) => p.champ === `solution.conduite_a_tenir.${n}`)!;
    expect(origine(b, "solution.conduite_a_tenir.0")?.source).toBe(avant(1).source);
    expect(origine(b, "solution.conduite_a_tenir.3")?.source).toBe(avant(4).source);
    expect(origine(b, "solution.conduite_a_tenir.4")).toBeUndefined();
    expect(b.retraits[0]).toContain(cas.contenu.solution.conduite_a_tenir[0]);
  });

  it("garde les poids d'une hypothèse renommée et retire ceux d'une hypothèse supprimée", () => {
    const [premiere, seconde] = cas.contenu.solution.differentiels as [string, string];
    const poids = (b: m.Brouillon, nom: string) =>
      m.composer(b).contenu.solution.indices_cles.map((i) => i.poids.find((p) => p.hypothese === nom)?.valeur);
    const renomme = m.modifier(depart, "solution.differentiels.0", "Autre nom");
    expect(poids(renomme, "Autre nom")).toEqual(poids(depart, premiere));
    const retire = m.retirer(depart, "solution.differentiels", 0);
    expect(poids(retire, premiere).every((v) => v === undefined)).toBe(true);
    expect(poids(retire, seconde)).toEqual(poids(depart, seconde));
  });

  it("donne un poids et un identifiant libre à un nouvel indice", () => {
    const indices = cas.contenu.solution.indices_cles;
    const id = m.idLibre(indices, "INF-002", "indice");
    expect(indices.map((i) => i.id)).not.toContain(id);
    expect(m.idLibre([{ id: "inf-002-examen-2" }], "INF-002", "examen")).toBe("inf-002-examen-3");
    let b = m.ajouter(depart, "solution.indices_cles", { id, libelle: "", poids: [] });
    expect(m.controler(m.composer(b))[0]?.champ).toBe(`solution.indices_cles.${indices.length}.libelle`);
    b = m.peser(m.modifier(b, `solution.indices_cles.${indices.length}.libelle`, "Langue saburrale"), indices.length, 0, -2);
    expect(m.composer(b).contenu.solution.indices_cles.at(-1)).toEqual({ id, libelle: "Langue saburrale", poids: [{ hypothese: cas.contenu.solution.diagnostic, valeur: -2 }] });
    expect(m.controler(m.composer(b))).toEqual([]);
  });

  it("met à jour la rubrique quand une liste se remplit ou se vide", () => {
    const b = m.ajouter(depart, "traitements_en_cours", { nom: "Paracétamol", mode_transmission: null, debut: null, observation: null, efficacite: null });
    expect(origine(b, "traitements_en_cours")?.statut).toBe("ajoute");
    expect(origine(m.retirer(b, "traitements_en_cours", 0), "traitements_en_cours")?.statut).toBe("absent");
  });

  it("n'envoie pas les textes de liste laissés vides", () => {
    const b = m.ajouter(depart, "solution.differentiels", "");
    expect(m.composer(b).contenu.solution.differentiels).toEqual(cas.contenu.solution.differentiels);
    expect(m.estModifie(depart, b)).toBe(false);
  });

  it("crée puis efface les antécédents obstétricaux absents", () => {
    const b = m.modifier(depart, "antecedents_medicaux.obstetricaux.nombre_grossesses", "2");
    expect(m.composer(b).contenu.antecedents_medicaux.obstetricaux).toEqual({ nombre_grossesses: "2", date: null });
    const efface = m.modifier(b, "antecedents_medicaux.obstetricaux.nombre_grossesses", "");
    expect(m.composer(efface).contenu.antecedents_medicaux.obstetricaux).toBeNull();
    expect(m.estModifie(depart, efface)).toBe(false);
  });

  it("refuse un doublon d'hypothèse et un lien incorrect", () => {
    let b = m.modifier(depart, "solution.differentiels.0", cas.contenu.solution.diagnostic.toUpperCase());
    b = m.modifier(b, "solution.sources.0.lien", "javascript:alert(1)");
    expect(m.controler(m.composer(b)).map((d) => d.champ).sort()).toEqual(["solution.differentiels.0", "solution.sources.0.lien"]);
  });

  it("n'envoie leurres et synonymes que si le service les a fournis", () => {
    expect(m.composer(depart).conduites_leurres).toEqual(["Ne rien faire."]);
    const sans = m.composer(m.ouvrir({ ...cas, conduites_leurres: undefined, synonymes_diagnostic: undefined }));
    expect(sans).not.toHaveProperty("conduites_leurres");
    expect(sans).not.toHaveProperty("synonymes_diagnostic");
  });
});
