"use client";

import { Check, MessageSquareWarning } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Chargement, EnTete, EtatErreur, EtatVide, Etiquette, Panneau, Selecteur } from "@/composants/ui";
import { StatutIncoherence, type Incoherence } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { cx } from "@/lib/classes";
import { dateHeure, STATUTS_INCOHERENCE } from "@/lib/libelles";
import { useIncoherences } from "@/lib/requetes";
import { libelleChamp } from "./modele";

export function Incoherences() {
  const requete = useIncoherences();
  const [statut, setStatut] = useState("");
  const liste = requete.data?.filter((i) => !statut || i.statut === statut);
  return (
    <>
      <EnTete titre="Incohérences" detail="Signalées à COMPUCLINIC, qui vous répond ici." />
      {requete.data && requete.data.length > 0 && (
        <Selecteur libelle="Statut" classe="mb-3 max-w-60" value={statut} onChange={(e) => setStatut(e.target.value)}>
          <option value="">Tous</option>
          {StatutIncoherence.options.map((s) => (
            <option key={s} value={s}>{STATUTS_INCOHERENCE[s]}</option>
          ))}
        </Selecteur>
      )}
      {/* Une actualisation ratée ne fait pas disparaître la liste déjà lue. */}
      {requete.error && <EtatErreur message={messageErreur(requete.error)} reessayer={() => void requete.refetch()} />}
      {requete.isPending && <Chargement libelle="Chargement des incohérences" />}
      {liste?.length === 0 && (
        <Panneau>
          <EtatVide titre="Aucune incohérence" icone={MessageSquareWarning}>{statut ? "Aucune n’a ce statut." : "Pour en signaler une, ouvrez un cas puis choisissez « Signaler »."}</EtatVide>
        </Panneau>
      )}
      <ul className="flex flex-col gap-3">
        {liste?.map((i) => (
          <Ligne key={i.id} incoherence={i} />
        ))}
      </ul>
    </>
  );
}

function Ligne({ incoherence: i }: { incoherence: Incoherence }) {
  return (
    <li className="rounded-panneau border border-filet bg-white p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/expert/cas/${i.cas_id}`} className="font-semibold text-bleu underline">{i.cas_code}</Link>
        <span className="font-semibold">{libelleChamp(i.champ)}</span>
        <Etiquette ton={i.statut === "traitee" ? "plein" : "bleu"}>{STATUTS_INCOHERENCE[i.statut]}</Etiquette>
        <span className="text-petit text-encre-2">par {i.auteur}</span>
      </div>
      <p className="my-2 whitespace-pre-line wrap-anywhere">{i.description}</p>
      <ol aria-label="Étapes" className="flex flex-wrap gap-x-4 gap-y-1 text-petit">
        {StatutIncoherence.options.map((s) => {
          const etape = i.etapes.find((e) => e.statut === s);
          return (
            <li key={s} className={cx("flex items-center gap-1", etape ? "text-encre" : "text-encre-2")}>
              {etape ? <Check size={12} aria-hidden className="text-bleu" /> : <span aria-hidden className="size-2 rounded-full border border-bord" />}
              {STATUTS_INCOHERENCE[s]}
              {etape ? <time dateTime={etape.date}>le {dateHeure(etape.date)}</time> : " : en attente"}
            </li>
          );
        })}
      </ol>
      {i.reponse && (
        <blockquote className="mt-2 border-l-2 border-bleu-moyen pl-2 wrap-anywhere">
          <span className="font-semibold">Réponse de COMPUCLINIC :</span> {i.reponse}
        </blockquote>
      )}
    </li>
  );
}
