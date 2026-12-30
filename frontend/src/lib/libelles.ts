import type { Aide, Competence, ErreurTypique, Palier, Role, Rubrique, StatutCas, StatutIncoherence } from "@/contrats";

export const COMPETENCES: Record<Competence, string> = {
  interrogatoire: "Interrogatoire",
  examen_physique: "Examen physique",
  choix_examens: "Choix des examens",
  raisonnement: "Raisonnement",
  conduite: "Conduite à tenir",
};
export const PALIERS: Record<Palier, string> = {
  non_evalue: "Pas encore évalué",
  a_travailler: "À travailler",
  en_cours: "En cours",
  acquis: "Acquis",
};
export const RUBRIQUES: Record<Rubrique, string> = {
  donnees_personnelles: "Données personnelles",
  motif: "Motif de consultation",
  symptomes: "Symptômes",
  antecedents_familiaux: "Antécédents familiaux",
  antecedents_medicaux: "Antécédents médicaux",
  traitement_en_cours: "Traitement en cours",
  mode_de_vie: "Mode de vie",
  constantes: "Constantes",
  examen_physique: "Examen physique",
  examens_complementaires: "Examens complémentaires",
};
export const STATUTS_CAS: Record<StatutCas, string> = {
  brouillon: "Brouillon",
  a_verifier: "À vérifier",
  valide: "Validé",
  rejete: "Rejeté",
};
export const STATUTS_INCOHERENCE: Record<StatutIncoherence, string> = {
  signalee: "Signalée",
  transmise: "Transmise",
  traitee: "Traitée",
};
export const ERREURS_TYPIQUES: Record<ErreurTypique, string> = {
  conclusion_prematuree: "Conclusion prématurée",
  differentiel_oublie: "Différentiel oublié",
  examen_inutile: "Examen inutile",
  signe_gravite_ignore: "Signe de gravité ignoré",
};
export const ROLES: Record<Role, string> = { apprenant: "Apprenant", expert: "Expert", administrateur: "Administrateur" };
export const DIFFICULTES = { 1: "Facile", 2: "Intermédiaire", 3: "Difficile" } as const;
export const INDICES: Record<Aide["type"], string> = {
  orientation: "Orientation",
  focalisation: "Focalisation",
  interpretation: "Interprétation",
  explication: "Explication",
};
export const CONFIANCES = ["Faible", "Modérée", "Élevée", "Très élevée"] as const;

const FUSEAU = "Africa/Douala";
export const dateHeure = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: FUSEAU }).format(new Date(iso));
export const dateCourte = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: FUSEAU }).format(new Date(iso));
export const pourcent = (valeur: number) => `${Math.round(valeur * 100)} %`;
