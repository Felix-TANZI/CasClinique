"use client";

import { Check, Circle, MessageSquareWarning } from "lucide-react";
import Link from "next/link";
import { Chargement, EnTete, EtatErreur, EtatVide, Panneau, Tableau } from "@/composants/ui";
import { StatutIncoherence, type Incoherence } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { cx } from "@/lib/classes";
import { STATUTS_INCOHERENCE, dateHeure } from "@/lib/libelles";
import { useIncoherences } from "@/lib/requetes";
import { libelleChamp } from "./editeur/structure";

function Suivi({ etapes }: { etapes: Incoherence["etapes"] }) {
  return (
    <ol aria-label="Suivi" className="flex gap-3">
      {StatutIncoherence.options.map((statut) => {
        const etape = etapes.find((e) => e.statut === statut);
        const Icone = etape ? Check : Circle;
        return (
          <li key={statut} className={cx("min-w-24 text-petit", etape ? "text-encre" : "text-encre-2")}>
            <span className={cx("flex items-center gap-1", etape && "font-semibold")}>
              <Icone size={12} aria-hidden className={etape ? "text-bleu" : "text-bord"} />
              {STATUTS_INCOHERENCE[statut]}
            </span>
            {etape ? <time dateTime={etape.date} className="text-encre-2">{dateHeure(etape.date)}</time> : "En attente"}
          </li>
        );
      })}
    </ol>
  );
}

const LienCas = ({ incoherence: i }: { incoherence: Incoherence }) => (
  <Link href={`/expert/cas/${i.cas_id}`} className="inline-flex min-h-6 items-center font-semibold whitespace-nowrap text-bleu underline-offset-2 hover:underline pointer-coarse:min-h-11">
    {i.cas_code}
  </Link>
);
const Reponse = ({ texte }: { texte: string | null }) => (texte ? <>{texte}</> : <span className="text-encre-2">Pas encore de réponse</span>);

export function SuiviIncoherences() {
  const requete = useIncoherences();
  const { data } = requete;
  return (
    <>
      <EnTete titre="Incohérences signalées" />
      <Panneau corps="">
        {requete.isPending && <Chargement libelle="Chargement des signalements" />}
        {requete.isError && !data && <EtatErreur message={messageErreur(requete.error)} reessayer={() => void requete.refetch()} />}
        {data?.length === 0 && (
          <EtatVide titre="Aucune incohérence signalée" icone={MessageSquareWarning}>
            Le signalement se fait depuis un cas.
          </EtatVide>
        )}
        {data && data.length > 0 && (
          <>
            <div className="max-lg:hidden">
              <Tableau legende="Incohérences signalées" colonnes={["Cas", "Champ", "Description", "Suivi", "Réponse"]}>
                {data.map((i) => (
                  <tr key={i.id} className="align-top">
                    <td><LienCas incoherence={i} /></td>
                    <td className="max-w-48">{libelleChamp(i.champ)}</td>
                    <td className="min-w-56 break-words whitespace-pre-line">{i.description}<span className="block text-petit text-encre-2">{i.auteur}</span></td>
                    <td><Suivi etapes={i.etapes} /></td>
                    <td className="max-w-64"><Reponse texte={i.reponse} /></td>
                  </tr>
                ))}
              </Tableau>
            </div>
            <ul aria-label="Incohérences signalées" className="divide-y divide-filet lg:hidden">
              {data.map((i) => (
                <li key={i.id} className="flex flex-col gap-1.5 px-3 py-2">
                  <p className="flex items-center gap-2"><LienCas incoherence={i} /> <span className="min-w-0 truncate text-encre-2">{libelleChamp(i.champ)}</span></p>
                  <p className="break-words whitespace-pre-line">{i.description}</p>
                  <Suivi etapes={i.etapes} />
                  <p className="text-petit"><Reponse texte={i.reponse} /></p>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panneau>
    </>
  );
}
