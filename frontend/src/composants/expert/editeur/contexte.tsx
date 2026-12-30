"use client";

import { createContext, useContext } from "react";
import type { ChampSuspect } from "@/contrats";
import type { Brouillon, Erreurs } from "./brouillon";

type Editeur = {
  brouillon: Brouillon;
  changer: (etape: (b: Brouillon) => Brouillon) => void;
  erreurs: Erreurs;
  suspects: ChampSuspect[]; // Seulement ceux qui restent à relire.
  aller: (chemin: string) => void;
};
export const ContexteEditeur = createContext<Editeur | null>(null);

export function useEditeur() {
  const editeur = useContext(ContexteEditeur);
  if (!editeur) throw new Error("L’éditeur de cas est absent.");
  return editeur;
}
