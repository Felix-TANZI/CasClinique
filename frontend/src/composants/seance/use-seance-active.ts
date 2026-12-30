"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useAvis } from "@/composants/ui";
import type { ActionSeance, Decouverte, Seance } from "@/contrats";
import { ErreurRequete, messageErreur } from "@/lib/api";
import { RUBRIQUES } from "@/lib/libelles";
import { useAgir, useDemanderAide, useQuestionner } from "@/lib/requetes";

export const cleAction = (action: ActionSeance) => `${action.type}:${action.cible}`;

function resumer(nouvelles: Decouverte[]) {
  if (nouvelles.length <= 2) return `Ajouté au dossier. ${nouvelles.map((d) => `${d.libelle} : ${d.valeur}`).join(". ")}`;
  const rubriques = [...new Set(nouvelles.map((d) => RUBRIQUES[d.rubrique]))].join(", ");
  return `${nouvelles.length} informations ajoutées au dossier : ${rubriques}`;
}

// Les étapes partent l'une après l'autre : une réponse lente n'écrase jamais une plus récente.
export function useSeanceActive(id: string) {
  const client = useQueryClient();
  const annoncer = useAvis();
  const agir = useAgir(id);
  const questionner = useQuestionner(id);
  const aider = useDemanderAide(id);
  const file = useRef<Promise<unknown>>(Promise.resolve());
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [enAttente, setEnAttente] = useState<string[]>([]);
  const [nouvelles, setNouvelles] = useState<string[]>([]);
  const [annonce, setAnnonce] = useState("");

  useEffect(() => () => clearTimeout(minuterie.current), []);

  const signaler = (avant: Seance | undefined, apres: Seance) => {
    const connues = new Set(avant?.decouvertes.map((d) => d.id));
    const ajoutees = apres.decouvertes.filter((d) => !connues.has(d.id));
    if (ajoutees.length === 0) return;
    setNouvelles(ajoutees.map((d) => d.id));
    setAnnonce(resumer(ajoutees));
    clearTimeout(minuterie.current);
    minuterie.current = setTimeout(() => setNouvelles([]), 4000);
  };

  const enchainer = async (cle: string, etape: () => Promise<Seance>) => {
    setEnAttente((liste) => [...liste, cle]);
    const suite = file.current.then(async () => {
      const avant = client.getQueryData<Seance>(["seance", id]);
      signaler(avant, await etape());
    });
    file.current = suite.catch(() => undefined);
    try {
      await suite;
    } catch (erreur) {
      if (erreur instanceof ErreurRequete && erreur.code === "seance_terminee")
        void client.invalidateQueries({ queryKey: ["seance", id] });
      throw erreur;
    } finally {
      setEnAttente((liste) => liste.toSpliced(liste.indexOf(cle), 1));
    }
  };

  return {
    enAttente,
    nouvelles,
    annonce,
    questionner: (texte: string) => enchainer("message", () => questionner.mutateAsync({ texte })),
    aider: () => enchainer("aide", () => aider.mutateAsync()),
    agir: async (action: ActionSeance) => {
      try {
        await enchainer(cleAction(action), () => agir.mutateAsync(action));
        return true;
      } catch (erreur) {
        annoncer(messageErreur(erreur), "erreur");
        return false;
      }
    },
  };
}
