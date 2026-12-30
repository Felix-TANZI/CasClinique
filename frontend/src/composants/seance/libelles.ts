import type { Aide } from "@/contrats";

export const POINTS_PAR_INDICE = 5;
export const TYPES_INDICE: readonly Aide["type"][] = ["orientation", "focalisation", "interpretation", "explication"];
export const QUESTIONS_TYPES = [
  "Quels symptômes ressentez-vous ?",
  "Depuis quand avez-vous ces symptômes ?",
  "Avez-vous des antécédents médicaux ?",
  "Prenez-vous un traitement ?",
  "Y a-t-il des maladies dans votre famille ?",
  "Avez-vous voyagé récemment ?",
  "Quel âge avez-vous ?",
];
export const DIFFERENTIELS_MAX = 6;

export const cleTexte = (texte: string) =>
  texte.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim();
