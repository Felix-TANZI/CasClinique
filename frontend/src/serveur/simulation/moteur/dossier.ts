import type { ContenuCas, Rubrique } from "@/contrats";

const vide = (valeur: unknown): boolean => {
  if (valeur === null || valeur === undefined) return true;
  if (typeof valeur === "string") return valeur.trim() === "";
  if (Array.isArray(valeur)) return valeur.length === 0;
  return typeof valeur === "object" && Object.values(valeur).every(vide);
};

export function rubriquesManquantes(contenu: ContenuCas): Rubrique[] {
  const rubriques: [Rubrique, unknown][] = [
    ["donnees_personnelles", contenu.donnees_personnelles],
    ["motif", contenu.motif],
    ["symptomes", contenu.symptomes],
    ["antecedents_familiaux", contenu.antecedents_familiaux],
    ["antecedents_medicaux", contenu.antecedents_medicaux],
    ["traitement_en_cours", contenu.traitements_en_cours],
    ["mode_de_vie", contenu.mode_de_vie],
    ["constantes", contenu.constantes],
    ["examen_physique", contenu.examen_physique],
    ["examens_complementaires", contenu.examens_complementaires],
  ];
  return rubriques.filter(([, valeur]) => vide(valeur)).map(([rubrique]) => rubrique);
}

// Le motif est affiché d'emblée ; constantes et examens relèvent d'autres compétences.
const RUBRIQUES_INTERROGATOIRE: readonly Rubrique[] = [
  "donnees_personnelles",
  "symptomes",
  "antecedents_familiaux",
  "antecedents_medicaux",
  "traitement_en_cours",
  "mode_de_vie",
];

export function rubriquesInterrogeables(contenu: ContenuCas): Rubrique[] {
  const manquantes = rubriquesManquantes(contenu);
  return RUBRIQUES_INTERROGATOIRE.filter((rubrique) => !manquantes.includes(rubrique));
}
