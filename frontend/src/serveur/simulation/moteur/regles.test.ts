// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { Competence } from "@/contrats";
import { classer, pointsAvecRetrait } from "./bareme";
import { actualiser, palier, PARAMETRES_BKT, POINT_FIXE_BAS, suivre } from "./bkt";
import { repondre } from "./dialogue";
import type { Observation } from "./etat";
import { celluleCsv } from "./export";
import { CONSULTATIONS_FICTIVES, creerCasExtrait, empreinteConsultation, structurer } from "./extraction";
import { casFactice, contenuFactice } from "./factices";
import { signesIgnores, signesPresents } from "./gravite";
import { masquerDiagnostic } from "./masque";
import { melanger } from "./melange";
import { cle, normaliser } from "./texte";
import { choisirCas, COMPETENCES } from "./tuteur";

const cas = casFactice();
const demander = (question: string) => repondre(cas, question, ["Maladie thêta", "Syndrome zêta aigu"]);

describe("maîtrise", () => {
  it("TU01 - une réussite puis un échec : la maîtrise monte, baisse et reste entre 0 et 1", () => {
    const monte = actualiser(PARAMETRES_BKT.initiale, true);
    const baisse = actualiser(monte, false);
    expect(monte).toBeGreaterThan(PARAMETRES_BKT.initiale);
    expect(baisse).toBeLessThan(monte);
    for (const v of [monte, baisse]) expect(v > 0 && v < 1).toBe(true);
  });

  it.each([
    [[true, true, true], 0.972],
    [[true, true, false], 0.517],
    [[true, false, true], 0.617],
    [[false], 0.127],
    [[false, false, false], 0.115],
  ])("retrouve la valeur de contrôle pour %j", (suite, attendue) => {
    expect(suivre(suite)).toBeCloseTo(attendue, 3);
  });

  it("TU01 - monte et baisse dans toute suite de dix réponses partie de la valeur initiale", () => {
    for (let n = 0; n < 1024; n++) {
      let m: number = PARAMETRES_BKT.initiale;
      for (let i = 0; i < 10; i++) {
        const reussite = ((n >> i) & 1) === 1;
        const suivante = actualiser(m, reussite);
        expect(reussite ? suivante > m : suivante < m).toBe(true);
        expect(suivante > 0 && suivante < 1).toBe(true);
        m = suivante;
      }
    }
  });

  it("documente l'exception : sous le point fixe bas, un échec ferait monter la maîtrise", () => {
    expect(POINT_FIXE_BAS).toBeCloseTo(4 / 35, 6);
    expect(actualiser(0.05, false)).toBeGreaterThan(0.05);
    expect(actualiser(POINT_FIXE_BAS + 0.001, false)).toBeLessThan(POINT_FIXE_BAS + 0.001);
  });

  it("fixe les paliers", () => {
    expect(palier(0.2, 0)).toBe("non_evalue");
    expect(palier(0.49, 1)).toBe("a_travailler");
    expect(palier(0.5, 1)).toBe("en_cours");
    expect(palier(0.97, 2)).toBe("en_cours");
    expect(palier(0.95, 3)).toBe("acquis");
  });
});

describe("comparaison et points", () => {
  it("TU06 - classe un diagnostic exact, un différentiel puis un faux", () => {
    expect(classer("  SYNDROME zeta, aigu ", cas)).toBe("exact");
    expect(classer("Zêta aigu", cas)).toBe("exact");
    expect(classer("maladie eta", cas)).toBe("differentiel");
    expect(classer("Rhume", cas)).toBe("faux");
    expect(classer("Zêta", cas)).toBe("faux");
  });

  it("ignore accents, casse, ponctuation et articles", () => {
    expect(normaliser("Œdème, À l'Effort !")).toBe("oedeme a l effort");
    expect(cle("Fièvre de la typhoïde")).toBe(cle("fievre typhoide"));
  });

  it("retire une part par mauvais choix, sans passer sous zéro", () => {
    expect(pointsAvecRetrait(20, 4, 4, 0)).toBe(20);
    expect(pointsAvecRetrait(20, 4, 3, 1)).toBe(10);
    expect(pointsAvecRetrait(20, 2, 1, 3)).toBe(0);
    expect(pointsAvecRetrait(20, 0, 0, 1)).toBe(15);
  });

  it("mélange de façon stable sans regrouper les bonnes réponses en tête", () => {
    const elements = ["b1", "b2", "f1", "f2"];
    const bonne = (e: string) => e.startsWith("b");
    const ordres = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const ordre = melanger(`graine-${i}`, elements, (e) => e, bonne);
      expect(melanger(`graine-${i}`, elements, (e) => e, bonne)).toEqual(ordre);
      expect([...ordre].sort()).toEqual(elements);
      expect(ordre.slice(0, 2).every(bonne)).toBe(false);
      ordres.add(ordre.join());
    }
    expect(ordres.size).toBeGreaterThan(10);
  });
});

it("masque le diagnostic dans un libellé affiché avant la conclusion", () => {
  expect(masquerDiagnostic("Éviter ceci dans le syndrome zêta aigu.", cas)).toBe("Éviter ceci dans cette maladie.");
  expect(masquerDiagnostic("Traiter sans délai", cas)).toBe("Traiter sans délai");
});

describe("signes de gravité", () => {
  it("ne retient que les signes affirmés dans le dossier", () => {
    expect(signesPresents(cas).map((s) => s.signe)).toEqual(["Trouble de la conscience"]);
  });

  it("signale un signe ni exploré ni mentionné", () => {
    expect(signesIgnores(cas, [], "Rien à signaler")).toEqual(["Trouble de la conscience"]);
    expect(signesIgnores(cas, ["symptomes-1-debut"], "")).toEqual([]);
    expect(signesIgnores(cas, [], "La conscience est altérée")).toEqual([]);
    expect(signesIgnores(cas, ["symptomes-0"], "")).toHaveLength(1);
  });
});

describe("dialogue", () => {
  it.each([
    ["Quel âge avez-vous ?", "40-49 ans", "donnees_personnelles"],
    ["Quel est votre métier ?", "Enseignante", "donnees_personnelles"],
    ["Avez-vous des enfants ?", "2", "donnees_personnelles"],
    ["Qu'est-ce qui vous amène ?", "Malaise depuis hier", "motif"],
    ["Que ressentez-vous ?", "fièvre", "symptomes"],
    ["Depuis quand avez-vous de la fièvre ?", "il y a 2 jours", "symptomes"],
    ["Où avez-vous mal ?", "générale", "symptomes"],
    ["Est-ce que ça s'aggrave ?", "aggravation", "symptomes"],
    ["Quelle est l'intensité de la fièvre ?", "modéré", "symptomes"],
    ["Combien de fois par jour avez-vous de la fièvre ?", "le soir", "symptomes"],
    ["Y a-t-il des maladies dans la famille ?", "Mère diabétique", "antecedents_familiaux"],
    ["Avez-vous des allergies ?", "Pénicilline", "antecedents_medicaux"],
    ["Quels sont vos antécédents ?", "Asthme", "antecedents_medicaux"],
    ["Êtes-vous asthmatique ?", "Asthme", "antecedents_medicaux"],
    ["Combien de grossesses avez-vous eues ?", "2", "antecedents_medicaux"],
    ["Prenez-vous du paracétamol ?", "Paracétamol", "traitement_en_cours"],
    ["Prenez-vous des médicaments ?", "Paracétamol", "traitement_en_cours"],
    ["Quelle eau buvez-vous ?", "Eau de forage", "mode_de_vie"],
    ["Avez-vous un animal ?", "un chien", "mode_de_vie"],
    ["Avez-vous voyagé récemment ?", "Zone rurale", "mode_de_vie"],
    ["Faites-vous du sport ?", "Marche", "mode_de_vie"],
    ["Fumez-vous ?", "Tabac", "mode_de_vie"],
    ["Quelle est la température ?", "39 °C", "constantes"],
    ["Quelle est sa tension ?", "110/70 mmHg", "constantes"],
    ["J'examine l'abdomen", "Souple", "examen_physique"],
  ])("répond à « %s »", (question, attendu, rubrique) => {
    const r = demander(question);
    expect(r.message.disponible).toBe(true);
    expect(r.message.texte).toContain(attendu);
    expect(r.decouvertes.some((d) => d.rubrique === rubrique && d.disponible)).toBe(true);
  });

  it.each([
    "Avez-vous été opéré ?",
    "Dormez-vous sous une moustiquaire ?",
    "Quel est votre groupe sanguin ?",
    "Êtes-vous mariée ?",
    "Quelle est la saturation ?",
    "Combien de temps dure la fièvre ?",
    "Avez-vous de la toux ?",
    "Buvez-vous de l'alcool ?",
    "Avez-vous des troubles de la vue ?",
    "Avez-vous mal au ventre ?",
    "Avez-vous du diabète ?",
    "J'ausculte les poumons",
  ])("TU07 - « %s » porte sur une information absente : Non disponible", (question) => {
    const r = demander(question);
    expect(r.message.disponible).toBe(false);
    expect(r.message.texte).toMatch(/^Non disponible/);
    expect(r.message.texte).not.toContain("non reconnue");
    expect(r.decouvertes.every((d) => !d.disponible)).toBe(true);
  });

  it("TU07 - distingue une question non reconnue et propose une reformulation", () => {
    const { message, decouvertes } = demander("Blabla turlututu ?");
    expect(message).toMatchObject({ auteur: "tuteur", disponible: false });
    expect(message.texte).toMatch(/^Non disponible : question non reconnue\. Reformulez/);
    expect(decouvertes).toEqual([]);
  });

  it.each(["Quel est le diagnostic ?", "Est-ce un syndrome zêta aigu ?", "Est-ce une maladie thêta ?", "Quelle maladie ai-je ?"])(
    "refuse « %s » sans rien révéler",
    (question) => {
      const { message, decouvertes } = demander(question);
      expect(message.auteur).toBe("tuteur");
      expect(message.texte).toContain("Je ne peux pas vous donner le diagnostic");
      expect(decouvertes).toEqual([]);
    },
  );

  it("renvoie vers le panneau pour un examen complémentaire", () => {
    expect(demander("Je voudrais un scanner").message.texte).toContain("panneau Examens");
  });
});

describe("TU04 - choix du cas", () => {
  const trois = [
    casFactice({ id: "a", code: "A", pathologie: "PA" }),
    casFactice({ id: "b", code: "B", pathologie: "PB" }),
    casFactice({ id: "c", code: "C", pathologie: "PC" }),
    casFactice({ id: "d", code: "D", pathologie: "PD", statut: "a_verifier" }),
  ];
  const obs = (competence: Competence, pathologie: string, reussite: boolean): Observation => ({
    utilisateur_id: "u",
    seance_id: "s",
    competence,
    pathologie,
    reussite,
  });
  const autresReussies = (sauf: Competence, pathologie: string) =>
    COMPETENCES.filter((c) => c !== sauf).map((c) => obs(c, pathologie, true));

  it("TU04 - cible la compétence la plus faible avec un cas validé non vu récemment", () => {
    const observations = [...autresReussies("conduite", "PA"), obs("conduite", "PA", false)];
    const choix = choisirCas(trois, observations, ["a"]);
    expect(choix?.competence).toBe("conduite");
    expect(choix?.cas.statut).toBe("valide");
    expect(choix?.cas.id).not.toBe("a");
    expect(choix?.raison).toContain("la conduite à tenir");
    expect(choix?.raison).not.toMatch(/P[ABCD]/);
  });

  it("TU04 - deux apprenants aux lacunes différentes reçoivent des cas différents", () => {
    const lacune = (faible: string, fort: string) => [
      ...COMPETENCES.map((c) => obs(c, fort, true)),
      ...autresReussies("raisonnement", faible),
      obs("raisonnement", faible, false),
    ];
    expect(choisirCas(trois, lacune("PB", "PC"), [])?.cas.id).toBe("b");
    expect(choisirCas(trois, lacune("PC", "PB"), [])?.cas.id).toBe("c");
  });

  it("adapte la difficulté à la maîtrise", () => {
    const niveaux = ([1, 2, 3] as const).map((d) => casFactice({ id: `n${d}`, code: `N${d}`, difficulte: d }));
    const reussites = (n: number) => COMPETENCES.flatMap((c) => Array.from({ length: n }, () => obs(c, "X", true)));
    expect([0, 1, 3].map((n) => choisirCas(niveaux, reussites(n), [])?.cas.difficulte)).toEqual([1, 2, 3]);
  });

  it("se replie sur un cas récent s'il ne reste rien d'autre", () => {
    expect(choisirCas(trois.slice(0, 1), [], ["a"])?.cas.id).toBe("a");
    expect(choisirCas(trois.slice(0, 2), [], ["b", "a"])?.cas.id).toBe("a");
    expect(choisirCas(trois.slice(3), [], [])).toBeNull();
  });
});

describe("extraction et export", () => {
  it("TU09 - la même consultation donne la même empreinte, qui dépend de la clé", () => {
    const [a, b] = [Buffer.from("cle-a"), Buffer.from("cle-b")];
    expect(empreinteConsultation(a, "consultation-1")).toBe(empreinteConsultation(a, " consultation-1 "));
    expect(empreinteConsultation(a, "consultation-1")).not.toBe(empreinteConsultation(a, "consultation-2"));
    expect(empreinteConsultation(a, "consultation-1")).not.toBe(empreinteConsultation(b, "consultation-1"));
    expect(empreinteConsultation(a, "consultation-1")).not.toContain("consultation");
  });

  it("TU10 - une consultation sans constantes est signalée incomplète, sans rien inventer", () => {
    const consultation = CONSULTATIONS_FICTIVES.find((c) => !c.constantes);
    if (!consultation) throw new Error("Consultation sans constantes attendue.");
    const extrait = creerCasExtrait(consultation, "EXT-001", "infectiologie", "2026-01-01T00:00:00.000Z");
    expect(structurer(consultation).constantes).toEqual([]);
    expect(extrait.rubriques_manquantes).toEqual(expect.arrayContaining(["constantes", "antecedents_familiaux"]));
    expect(extrait.provenance.find((p) => p.champ === "constantes")?.statut).toBe("absent");
    expect(extrait.contenu.solution.diagnostic).toBe("");
    expect(extrait).toMatchObject({ fictif: true, statut: "a_verifier" });
  });

  it.each(["=1+1", "+1", "-1", "@SOMME(A1)", "\t=1", " =1", "＝1"])("neutralise la formule %j", (valeur) => {
    expect(celluleCsv(valeur)).toBe(`"'${valeur}"`);
  });

  it("double les guillemets et garde un texte ordinaire", () => {
    expect(celluleCsv('dit "oui" ; puis non')).toBe('"dit ""oui"" ; puis non"');
    expect(celluleCsv(null)).toBe('""');
  });

  it("garde un contenu factice conforme", () => {
    expect(contenuFactice().solution.aides).toHaveLength(4);
  });
});
