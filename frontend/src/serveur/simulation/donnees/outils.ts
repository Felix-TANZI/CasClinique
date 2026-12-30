import type { ContenuCas, Difficulte, Pertinence, Provenance, Rubrique, StatutCas, Symptome, VersionCas } from "@/contrats";
import type { CasSimule } from "../types";
import { SOURCES, TITRES_COURTS, type CleSource } from "./sources";

type Appuye = { appui: CleSource[] };

type DefinitionCas = {
  code: string;
  statut: StatutCas;
  specialite_id: string;
  pathologie: string;
  difficulte: Difficulte;
  dossier: Omit<ContenuCas, "solution" | "examens_complementaires">;
  examens: ({ nom: string; resultat: string | null; anatomie: string; pertinence: Pertinence } & Appuye)[];
  solution: {
    diagnostic: { texte: string } & Appuye;
    differentiels: { noms: string[] } & Appuye;
    // Poids dans l'ordre : diagnostic retenu, puis chaque différentiel.
    indices: ({ libelle: string; poids: number[] } & Appuye)[];
    signes_gravite: { liste: string[] } & Appuye;
    conduite: ({ texte: string } & Appuye)[];
    explication: { texte: string } & Appuye;
    aides: [string, string, string, string];
    sources: CleSource[];
  };
  // Détails signalés absents dans le dossier, à l'intérieur d'une liste.
  absents?: string[];
  sans_objet?: string[];
  suspects?: { champ: string; extrait: string; raison: string }[];
  historique: Omit<VersionCas, "version">[];
  conduites_leurres: string[];
  synonymes_diagnostic: string[];
};

export function symptome(
  nom: string,
  localisation: string | null,
  debut: string | null,
  frequence: string | null,
  duree: string | null,
  evolution: string | null,
  activite_declenchante: string | null,
  degre: string | null,
): Symptome {
  return { nom, localisation, debut, frequence, duree, evolution, activite_declenchante, degre };
}

export const maladie = (nom: string, periode: string | null, observation: string | null) => ({
  nom,
  periode,
  observation,
  traitement: null,
  traitement_duree: null,
  traitement_posologie: null,
});

export const traitement = (nom: string, debut: string | null, observation: string | null) => ({
  nom,
  mode_transmission: null,
  debut,
  observation,
  efficacite: null,
});

export const constante = (nom: string, valeur: string, unite: string | null = null) => ({ nom, valeur, unite });

export const constantesVitales = (t: string, fc: string, ta: string, fr: string, spo2: string) => [
  constante("Température", t, "°C"),
  constante("Fréquence cardiaque", fc, "/min"),
  constante("Tension artérielle", ta, "mmHg"),
  constante("Fréquence respiratoire", fr, "/min"),
  constante("SpO2", spo2, "%"),
];

export const NEGATIF = "Recherché, négatif";

const RUBRIQUES: Record<Exclude<keyof ContenuCas, "solution">, Rubrique> = {
  donnees_personnelles: "donnees_personnelles",
  motif: "motif",
  symptomes: "symptomes",
  antecedents_familiaux: "antecedents_familiaux",
  antecedents_medicaux: "antecedents_medicaux",
  traitements_en_cours: "traitement_en_cours",
  mode_de_vie: "mode_de_vie",
  constantes: "constantes",
  examen_physique: "examen_physique",
  examens_complementaires: "examens_complementaires",
};

const estVide = (v: unknown): boolean =>
  v === null ||
  (Array.isArray(v) ? v.length === 0 : typeof v === "object" && Object.values(v as object).every(estVide));

const ajout = (champ: string, appui: CleSource[] = []): Provenance => ({
  champ,
  statut: "ajoute",
  auteur: "Équipe pédagogique",
  source: appui.length > 0 ? appui.map((cle) => TITRES_COURTS[cle]).join(" ; ") : null,
});

const lecture = (champ: string, absent: boolean): Provenance => ({
  champ,
  statut: absent ? "absent" : "present",
  auteur: null,
  source: null,
});

function provenanceDossier(contenu: ContenuCas, def: DefinitionCas): Provenance[] {
  const cles = Object.keys(RUBRIQUES) as (keyof typeof RUBRIQUES)[];
  const entrees = cles.flatMap((cle) => {
    const valeur = contenu[cle];
    if (valeur === null || typeof valeur !== "object" || Array.isArray(valeur)) return [lecture(cle, estVide(valeur))];
    return Object.entries(valeur).map(([sousCle, v]) => lecture(`${cle}.${sousCle}`, estVide(v)));
  });
  return [
    ...entrees.filter((e) => !def.sans_objet?.includes(e.champ)),
    ...(def.absents ?? []).map((champ) => lecture(champ, true)),
  ];
}

function provenanceAjouts({ examens, solution: s }: DefinitionCas): Provenance[] {
  return [
    ajout("difficulte"),
    ...examens.map((e, i) => ajout(`examens_complementaires.${i}.pertinence`, e.appui)),
    ajout("solution.diagnostic", s.diagnostic.appui),
    ajout("solution.differentiels", s.differentiels.appui),
    ...s.indices.flatMap((indice, i) => [
      ajout(`solution.indices_cles.${i}.libelle`, indice.appui),
      ajout(`solution.indices_cles.${i}.poids`),
    ]),
    ajout("solution.signes_gravite", s.signes_gravite.appui),
    ...s.conduite.map((c, i) => ajout(`solution.conduite_a_tenir.${i}`, c.appui)),
    ajout("solution.explication", s.explication.appui),
    ajout("solution.aides"),
    ajout("solution.sources"),
  ];
}

export function construireCas(def: DefinitionCas): CasSimule {
  const prefixe = def.code.toLowerCase();
  const { solution: s } = def;
  const hypotheses = [s.diagnostic.texte, ...s.differentiels.noms];

  const contenu: ContenuCas = {
    ...def.dossier,
    examens_complementaires: def.examens.map(({ nom, resultat, anatomie, pertinence }, i) => ({
      id: `${prefixe}-examen-${i + 1}`,
      nom,
      resultat,
      anatomie,
      pertinence,
    })),
    solution: {
      diagnostic: s.diagnostic.texte,
      differentiels: s.differentiels.noms,
      indices_cles: s.indices.map(({ libelle, poids }, i) => {
        if (poids.length !== hypotheses.length) throw new Error(`${def.code} : poids incomplets pour « ${libelle} ».`);
        return {
          id: `${prefixe}-indice-${i + 1}`,
          libelle,
          poids: hypotheses.map((hypothese, j) => ({ hypothese, valeur: poids[j] ?? 0 })),
        };
      }),
      signes_gravite: s.signes_gravite.liste,
      conduite_a_tenir: s.conduite.map((c) => c.texte),
      explication: s.explication.texte,
      sources: s.sources.map((cle) => SOURCES[cle]),
      aides: s.aides,
    },
  };

  const champs_suspects = (def.suspects ?? []).map((suspect, i) => ({
    id: `${prefixe}-suspect-${i + 1}`,
    ...suspect,
    traite: false,
  }));
  const historique = def.historique.map((etape, i) => ({ version: i + 1, ...etape }));

  return {
    id: `cas-${prefixe}`,
    code: def.code,
    fictif: true,
    statut: def.statut,
    specialite_id: def.specialite_id,
    pathologie: def.pathologie,
    difficulte: def.difficulte,
    motif: contenu.motif,
    champs_suspects_restants: champs_suspects.length,
    rubriques_manquantes: (Object.keys(RUBRIQUES) as (keyof typeof RUBRIQUES)[])
      .filter((cle) => estVide(contenu[cle]))
      .map((cle) => RUBRIQUES[cle]),
    modifie_le: historique.at(-1)?.date ?? "",
    version: historique.length,
    contenu,
    provenance: [...provenanceDossier(contenu, def), ...provenanceAjouts(def)],
    champs_suspects,
    historique,
    conduites_leurres: def.conduites_leurres,
    synonymes_diagnostic: def.synonymes_diagnostic,
  };
}
