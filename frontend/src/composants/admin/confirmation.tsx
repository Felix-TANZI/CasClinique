"use client";

import type { ReactNode } from "react";
import { Alerte, Bouton, Fenetre } from "@/composants/ui";
import { messageErreur } from "@/lib/api";

export function Confirmation({ titre, action, danger, enCours, erreur, confirmer, fermer, children }: {
  titre: string;
  action: string;
  danger?: boolean;
  enCours: boolean;
  erreur: unknown;
  confirmer: () => void;
  fermer: () => void;
  children: ReactNode;
}) {
  return (
    <Fenetre
      ouverte
      fermer={fermer}
      titre={titre}
      pied={
        <>
          <Bouton onClick={fermer}>Annuler</Bouton>
          <Bouton variante={danger ? "danger" : "principal"} enCours={enCours} onClick={confirmer}>{action}</Bouton>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {!!erreur && <Alerte ton="rouge">{messageErreur(erreur)}</Alerte>}
        {children}
      </div>
    </Fenetre>
  );
}
