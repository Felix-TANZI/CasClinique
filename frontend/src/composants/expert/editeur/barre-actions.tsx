"use client";

import { ArrowLeft, Check, CircleX, Lock, MessageSquareWarning, RotateCcw, Save } from "lucide-react";
import Link from "next/link";
import { Bouton, BoutonIcone, Champ, Difficulte, Etiquette, Infobulle } from "@/composants/ui";
import type { CasDetail } from "@/contrats";
import { EtiquetteStatut } from "../statut-cas";

type Props = {
  cas: CasDetail;
  retour: string;
  modifie: boolean;
  blocage: string | null;
  enCours: "enregistrer" | "decider" | null;
  commentaire: string;
  commenter: (texte: string) => void;
  enregistrer: () => void;
  valider: () => void;
  rejeter: () => void;
  signaler: () => void;
  annuler: () => void;
};

export function BarreActions({ cas, retour, modifie, blocage, enCours, commentaire, commenter, ...faire }: Props) {
  // Sur mobile, la ligne de titre défile : seules les actions restent en haut.
  return (
    <header className="sticky -top-16 z-20 -mx-3 -mt-3 mb-3 border-b border-filet bg-white px-3 py-2 md:-top-4 md:-mx-4 md:-mt-4 md:px-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 max-md:basis-full">
          <Infobulle texte="Retour à la liste">
            <Link href={retour} aria-label="Retour à la liste" className="commande -ml-1 inline-flex aspect-square items-center justify-center rounded-commande text-bleu hover:bg-bleu-pale">
              <ArrowLeft size={16} aria-hidden />
            </Link>
          </Infobulle>
          <h1 className="text-titre font-bold whitespace-nowrap">{cas.code}</h1>
          <EtiquetteStatut statut={cas.statut} />
          {cas.fictif && <Etiquette>Cas fictif</Etiquette>}
          <Difficulte niveau={cas.difficulte} />
          <p className="min-w-0 truncate text-encre-2 max-lg:hidden">{cas.pathologie}</p>
          <span className="ml-auto">
            <BoutonIcone libelle="Signaler une incohérence" icone={MessageSquareWarning} cote="basGauche" onClick={faire.signaler} />
          </span>
        </div>
        <div className="flex items-center gap-2 max-md:w-full">
          <BoutonIcone libelle="Annuler les modifications" icone={RotateCcw} disabled={!modifie} onClick={faire.annuler} />
          <Bouton className="max-md:flex-1 max-md:px-2" variante="danger" icone={CircleX} disabled={modifie || cas.statut === "rejete"} onClick={faire.rejeter}>
            Rejeter
          </Bouton>
          <Bouton
            className="max-md:flex-1 max-md:px-2"
            variante={modifie ? "secondaire" : "principal"}
            icone={Check}
            disabled={blocage !== null}
            aria-describedby={blocage ? "blocage" : undefined}
            enCours={enCours === "decider"}
            onClick={faire.valider}
          >
            Valider
          </Bouton>
          <Bouton
            className="max-md:flex-1 max-md:px-2"
            variante={modifie ? "principal" : "secondaire"}
            icone={Save}
            disabled={!modifie}
            enCours={enCours === "enregistrer"}
            onClick={faire.enregistrer}
          >
            Enregistrer
          </Bouton>
        </div>
      </div>
      {(blocage || modifie) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {blocage && (
            <p id="blocage" className="flex items-center gap-1.5 text-petit text-encre-2">
              <Lock size={12} aria-hidden className="shrink-0" />
              {blocage}
            </p>
          )}
          {modifie && cas.statut !== "a_verifier" && (
            <p role="status" className="text-petit font-semibold text-rouge">
              Enregistrer remettra ce cas « À vérifier »{cas.statut === "valide" && " : il ne sera plus proposé aux apprenants"}.
            </p>
          )}
          {modifie && (
            <Champ
              classe="min-w-56 flex-1"
              libelle="Commentaire de la correction"
              libelleMasque
              placeholder="Commentaire de la correction (facultatif)"
              maxLength={500}
              value={commentaire}
              onChange={(e) => commenter(e.target.value)}
            />
          )}
        </div>
      )}
    </header>
  );
}
