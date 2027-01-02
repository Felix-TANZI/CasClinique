import type { ContenuCas, Pertinence, Rubrique } from "@/contrats";
import { RUBRIQUES } from "@/lib/libelles";
import { lire, lireTexte } from "./chemins";

export type Section = Rubrique | "diagnostic" | "conduite" | "explication" | "aides";

export const SECTIONS: Record<Section, { libelle: string; racines: string[] }> = {
  motif: { libelle: RUBRIQUES.motif, racines: ["motif"] },
  donnees_personnelles: { libelle: RUBRIQUES.donnees_personnelles, racines: ["donnees_personnelles"] },
  symptomes: { libelle: RUBRIQUES.symptomes, racines: ["symptomes"] },
  antecedents_familiaux: { libelle: RUBRIQUES.antecedents_familiaux, racines: ["antecedents_familiaux"] },
  antecedents_medicaux: { libelle: RUBRIQUES.antecedents_medicaux, racines: ["antecedents_medicaux"] },
  traitement_en_cours: { libelle: RUBRIQUES.traitement_en_cours, racines: ["traitements_en_cours"] },
  mode_de_vie: { libelle: RUBRIQUES.mode_de_vie, racines: ["mode_de_vie"] },
  constantes: { libelle: RUBRIQUES.constantes, racines: ["constantes"] },
  examen_physique: { libelle: RUBRIQUES.examen_physique, racines: ["examen_physique"] },
  examens_complementaires: { libelle: RUBRIQUES.examens_complementaires, racines: ["examens_complementaires"] },
  diagnostic: { libelle: "Diagnostic et indices clés", racines: ["solution.diagnostic", "solution.differentiels", "solution.indices_cles", "pathologie", "difficulte", "synonymes_diagnostic"] },
  conduite: { libelle: "Conduite et gravité", racines: ["solution.conduite_a_tenir", "solution.signes_gravite", "conduites_leurres"] },
  explication: { libelle: "Explication et sources", racines: ["solution.explication", "solution.sources"] },
  aides: { libelle: "Indices progressifs", racines: ["solution.aides"] },
};
export const ORDRE = Object.keys(SECTIONS) as Section[];
export const DOSSIER = ORDRE.slice(0, 10);
export const SOLUTION = ORDRE.slice(10);

// Les rubriques courtes partagent le même écran.
const GROUPES: Section[][] = [
  ["motif", "donnees_personnelles"],
  ["symptomes"],
  ["antecedents_familiaux", "antecedents_medicaux"],
  ["traitement_en_cours", "mode_de_vie"],
  ["constantes", "examen_physique"],
  ["examens_complementaires"],
  ["diagnostic"],
  ["conduite"],
  ["explication", "aides"],
];
export const groupeDe = (section: Section) => GROUPES.find((g) => g.includes(section)) ?? [section];

export const sous = (chemin: string, racine: string) => chemin === racine || chemin.startsWith(`${racine}.`);
export const sectionDe = (chemin: string): Section => ORDRE.find((s) => SECTIONS[s].racines.some((r) => sous(chemin, r))) ?? "motif";

export type Colonne = { cle: string; libelle: string; requis?: boolean; classe?: string };
type Definition = { titre: string; un: string; grille: string; colonnes: Colonne[]; vierge: () => unknown };

const col = (cle: string, libelle: string, classe?: string): Colonne => ({ cle, libelle, classe });
const requis = (cle: string, libelle: string, classe?: string): Colonne => ({ cle, libelle, classe, requis: true });
const vide = (...cles: string[]) => Object.fromEntries(cles.map((c) => [c, null]));

export const LISTES = {
  symptomes: {
    titre: "Symptômes",
    un: "un symptôme",
    grille: "sm:grid-cols-2 lg:grid-cols-4",
    colonnes: [
      requis("nom", "Symptôme"),
      col("localisation", "Localisation"),
      col("debut", "Début"),
      col("frequence", "Fréquence"),
      col("duree", "Durée"),
      col("evolution", "Évolution"),
      col("activite_declenchante", "Activité déclenchante"),
      col("degre", "Degré"),
    ],
    vierge: () => ({ nom: "", ...vide("localisation", "debut", "frequence", "duree", "evolution", "activite_declenchante", "degre") }),
  },
  "antecedents_medicaux.allergies": {
    titre: "Allergies",
    un: "une allergie",
    grille: "sm:grid-cols-2",
    colonnes: [col("declencheur", "Déclencheur"), col("manifestation", "Manifestation")],
    vierge: () => vide("manifestation", "declencheur"),
  },
  "antecedents_medicaux.maladies": {
    titre: "Maladies",
    un: "une maladie",
    grille: "sm:grid-cols-2 lg:grid-cols-3",
    colonnes: [
      requis("nom", "Maladie"),
      col("periode", "Période"),
      col("observation", "Observation"),
      col("traitement", "Traitement"),
      col("traitement_duree", "Durée du traitement"),
      col("traitement_posologie", "Posologie"),
    ],
    vierge: () => ({ nom: "", ...vide("periode", "observation", "traitement", "traitement_duree", "traitement_posologie") }),
  },
  "antecedents_medicaux.chirurgies": {
    titre: "Chirurgies",
    un: "une chirurgie",
    grille: "sm:grid-cols-2",
    colonnes: [requis("nom", "Intervention"), col("date", "Date")],
    vierge: () => ({ nom: "", date: null }),
  },
  traitements_en_cours: {
    titre: "Traitements",
    un: "un traitement",
    grille: "sm:grid-cols-2 lg:grid-cols-3",
    colonnes: [
      requis("nom", "Traitement"),
      col("mode_transmission", "Voie d’administration"),
      col("debut", "Début"),
      col("efficacite", "Efficacité"),
      col("observation", "Observation", "lg:col-span-2"),
    ],
    vierge: () => ({ nom: "", ...vide("mode_transmission", "debut", "observation", "efficacite") }),
  },
  "mode_de_vie.voyages": {
    titre: "Voyages",
    un: "un voyage",
    grille: "sm:grid-cols-[2fr_1fr_1fr]",
    colonnes: [requis("lieu", "Lieu"), col("frequence", "Fréquence"), col("duree", "Durée")],
    vierge: () => ({ lieu: "", frequence: null, duree: null }),
  },
  "mode_de_vie.activites_physiques": {
    titre: "Activités physiques",
    un: "une activité physique",
    grille: "sm:grid-cols-[2fr_1fr]",
    colonnes: [requis("nom", "Activité"), col("frequence", "Fréquence")],
    vierge: () => ({ nom: "", frequence: null }),
  },
  "mode_de_vie.addictions": {
    titre: "Addictions",
    un: "une addiction",
    grille: "sm:grid-cols-[2fr_1fr_1fr]",
    colonnes: [requis("nom", "Substance ou pratique"), col("frequence", "Fréquence"), col("duree", "Durée")],
    vierge: () => ({ nom: "", frequence: null, duree: null }),
  },
  constantes: {
    titre: "Constantes",
    un: "une constante",
    grille: "grid-cols-[1.4fr_1fr_1fr] sm:grid-cols-[2fr_1fr_1fr]",
    colonnes: [requis("nom", "Constante"), requis("valeur", "Valeur"), col("unite", "Unité")],
    vierge: () => ({ nom: "", valeur: "", unite: null }),
  },
  examen_physique: {
    titre: "Examen physique",
    un: "un examen physique",
    grille: "sm:grid-cols-[1fr_2fr]",
    colonnes: [requis("nom", "Examen"), col("resultat", "Résultat")],
    vierge: () => ({ nom: "", resultat: null }),
  },
  examens_complementaires: {
    titre: "Examens complémentaires",
    un: "un examen complémentaire",
    grille: "sm:grid-cols-2 lg:grid-cols-[3fr_3fr_1.5fr_2fr]",
    colonnes: [requis("nom", "Examen"), col("resultat", "Résultat"), col("anatomie", "Anatomie")],
    vierge: () => ({ id: crypto.randomUUID(), nom: "", resultat: null, anatomie: null, pertinence: "pertinent" }),
  },
  "solution.differentiels": {
    titre: "Diagnostics différentiels",
    un: "un différentiel",
    grille: "sm:grid-cols-2",
    colonnes: [requis("", "Différentiel")],
    vierge: () => "",
  },
  "solution.indices_cles": {
    titre: "Indices clés",
    un: "un indice clé",
    grille: "",
    colonnes: [requis("libelle", "Indice clé")],
    vierge: () => ({ id: crypto.randomUUID(), libelle: "", poids: [] }),
  },
  "solution.conduite_a_tenir": {
    titre: "Conduite à tenir",
    un: "une conduite",
    grille: "",
    colonnes: [requis("", "Conduite")],
    vierge: () => "",
  },
  "solution.signes_gravite": {
    titre: "Signes de gravité",
    un: "un signe de gravité",
    grille: "sm:grid-cols-2",
    colonnes: [requis("", "Signe")],
    vierge: () => "",
  },
  "solution.sources": {
    titre: "Sources médicales",
    un: "une source",
    grille: "sm:grid-cols-[3fr_2fr_1fr]",
    colonnes: [requis("titre", "Titre"), requis("organisme", "Organisme"), requis("annee", "Année"), requis("lien", "Lien", "sm:col-span-3")],
    vierge: () => ({ titre: "", organisme: "", annee: "", lien: "" }),
  },
} satisfies Record<string, Definition>;
export type CheminListe = keyof typeof LISTES;
export const CHEMINS_LISTES = Object.keys(LISTES) as CheminListe[];
export const definition = (liste: CheminListe): Definition => LISTES[liste];

export const DONNEES_PERSONNELLES = [
  ["age", "Âge"],
  ["sexe", "Sexe"],
  ["etat_civil", "État civil"],
  ["profession", "Profession"],
  ["nombre_enfants", "Nombre d’enfants"],
  ["groupe_sanguin", "Groupe sanguin"],
] as const;
export const HABITUDES = [
  ["qualite_eau", "Qualité de l’eau"],
  ["moustiquaire", "Moustiquaire"],
  ["animal_compagnie", "Animal de compagnie"],
] as const;
export const OBSTETRICAUX = [
  ["nombre_grossesses", "Nombre de grossesses"],
  ["date", "Date"],
] as const;
export const NIVEAUX_AIDE = ["Orientation", "Focalisation", "Interprétation", "Explication"];
export const PERTINENCES: Record<Pertinence, string> = { indispensable: "Indispensable", pertinent: "Pertinent", inutile: "Inutile" };

const NOMS: Record<string, string> = {
  pathologie: "Pathologie",
  difficulte: "Difficulté",
  motif: RUBRIQUES.motif,
  donnees_personnelles: RUBRIQUES.donnees_personnelles,
  antecedents_familiaux: RUBRIQUES.antecedents_familiaux,
  antecedents_medicaux: RUBRIQUES.antecedents_medicaux,
  mode_de_vie: RUBRIQUES.mode_de_vie,
  "antecedents_medicaux.obstetricaux": "Obstétricaux",
  "solution.diagnostic": "Diagnostic retenu",
  "solution.explication": "Explication",
  "solution.aides": "Indices progressifs",
  pertinence: "Pertinence",
  poids: "Poids",
  ...Object.fromEntries([...DONNEES_PERSONNELLES, ...HABITUDES].map(([c, l]) => [c, l])),
  ...Object.fromEntries(OBSTETRICAUX.map(([c, l]) => [`antecedents_medicaux.obstetricaux.${c}`, l])),
};

// « symptomes.2.debut » devient « Symptômes, n° 3, Début ».
export function libelleChamp(chemin: string): string {
  const morceaux = chemin.split(".");
  const liste = CHEMINS_LISTES.find((l) => sous(chemin, l));
  return morceaux
    .map((cle, i) => {
      const prefixe = morceaux.slice(0, i + 1).join(".");
      if (prefixe === "solution") return null;
      if (/^\d+$/.test(cle)) return `n° ${Number(cle) + 1}`;
      if (liste && prefixe === liste) return LISTES[liste].titre;
      const colonne = liste && sous(prefixe, liste) ? definition(liste).colonnes.find((c) => c.cle === cle) : undefined;
      return colonne?.libelle ?? NOMS[prefixe] ?? NOMS[cle] ?? cle;
    })
    .filter(Boolean)
    .join(", ");
}

// Champs proposés au signalement : un champ simple, ou une ligne de liste avec son nom.
export function champsSignalables(contenu: ContenuCas): { section: Section; champs: [string, string][] }[] {
  const simples = [
    "motif",
    ...DONNEES_PERSONNELLES.map(([c]) => `donnees_personnelles.${c}`),
    "antecedents_familiaux",
    ...OBSTETRICAUX.map(([c]) => `antecedents_medicaux.obstetricaux.${c}`),
    ...HABITUDES.map(([c]) => `mode_de_vie.${c}`),
    "solution.diagnostic",
    "solution.explication",
  ].map((c): [string, string] => [c, libelleChamp(c)]);
  const lignes = CHEMINS_LISTES.flatMap((liste): [string, string][] => {
    const cle = definition(liste).colonnes[0]?.cle;
    return (lire(contenu, liste) as unknown[]).map((_, i) => {
      const chemin = `${liste}.${i}`;
      const nom = lireTexte(contenu, cle ? `${chemin}.${cle}` : chemin);
      return [chemin, `${LISTES[liste].titre}, n° ${i + 1}${nom ? ` : ${nom.slice(0, 60)}` : ""}`];
    });
  });
  const tous = [...simples, ...lignes];
  return ORDRE.map((section) => ({ section, champs: tous.filter(([c]) => sectionDe(c) === section) })).filter((g) => g.champs.length > 0);
}
