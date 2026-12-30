"use client";

import { CircleCheck, CircleSlash } from "lucide-react";
import type { ReactNode } from "react";
import { Alerte, Bouton, Etiquette, Fenetre, Tableau } from "@/composants/ui";
import { messageErreur } from "@/lib/api";

export const normaliser = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

// Tableau sur grand écran, liste compacte en dessous. Les infobulles peuvent dépasser du tableau.
export function DeuxFormats({ legende, colonnes, lignes, liste }: { legende: string; colonnes: ReactNode[]; lignes: ReactNode; liste: ReactNode }) {
  return (
    <>
      <div className="max-lg:hidden [&>[role=region]]:overflow-visible">
        <Tableau legende={legende} colonnes={colonnes}>
          {lignes}
        </Tableau>
      </div>
      <ul aria-label={legende} className="divide-y divide-filet lg:hidden">
        {liste}
      </ul>
    </>
  );
}

export const Actif = ({ actif, feminin }: { actif: boolean; feminin?: boolean }) => (
  <Etiquette ton={actif ? "bleu" : "neutre"} icone={actif ? CircleCheck : CircleSlash}>
    {actif ? (feminin ? "Active" : "Actif") : feminin ? "Désactivée" : "Désactivé"}
  </Etiquette>
);

export function Confirmation({
  ouverte,
  titre,
  action,
  danger,
  enCours,
  erreur,
  fermer,
  confirmer,
  children,
}: {
  ouverte: boolean;
  titre: string;
  action: string;
  danger: boolean;
  enCours: boolean;
  erreur: unknown;
  fermer: () => void;
  confirmer: () => void;
  children: ReactNode;
}) {
  return (
    <Fenetre
      ouverte={ouverte}
      fermer={fermer}
      titre={titre}
      pied={
        <>
          <Bouton onClick={fermer}>Annuler</Bouton>
          <Bouton variante={danger ? "danger" : "principal"} enCours={enCours} onClick={confirmer}>
            {action}
          </Bouton>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {!!erreur && <Alerte ton="rouge">{messageErreur(erreur)}</Alerte>}
        <p>{children}</p>
      </div>
    </Fenetre>
  );
}

export function PiedFormulaire({ action, enCours, fermer }: { action: string; enCours: boolean; fermer: () => void }) {
  return (
    <div className="sticky -bottom-4 -mx-4 mt-1 -mb-4 flex bg-white justify-end gap-2 border-t border-filet px-4 py-2.5">
      <Bouton onClick={fermer}>Annuler</Bouton>
      <Bouton type="submit" variante="principal" enCours={enCours}>
        {action}
      </Bouton>
    </div>
  );
}
