"use client";

import { CircleAlert, DatabaseZap, LoaderCircle } from "lucide-react";
import { Alerte, Bouton, Chargement, EnTete, EtatErreur, EtatVide, Etiquette, Panneau, Tableau, useAvis } from "@/composants/ui";
import type { Extraction } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { dateHeure } from "@/lib/libelles";
import { useExtractions, useLancerExtraction } from "@/lib/requetes";

const STATUTS = {
  en_cours: { libelle: "En cours", ton: "bleu" },
  reussie: { libelle: "Réussie", ton: "plein" },
  partielle: { libelle: "Partielle", ton: "neutre" },
  echouee: { libelle: "Échouée", ton: "rouge" },
} as const;

const bilan = (e: Extraction) =>
  e.statut === "en_cours"
    ? "Extraction en cours : en attente de l’agent COMPUCLINIC."
    : `Dernière extraction ${STATUTS[e.statut].libelle.toLowerCase()} : ${e.cas_crees} cas créés, ${e.doublons_ignores} doublons ignorés.`;

export function Extractions() {
  const extractions = useExtractions();
  const lancer = useLancerExtraction();
  const annoncer = useAvis();
  const derniere = extractions.data?.[0];
  const enCours = !!extractions.data?.some((e) => e.statut === "en_cours");

  return (
    <>
      <EnTete
        titre="Extractions"
        detail="Cas anonymisés reçus de COMPUCLINIC"
        actions={
          <Bouton variante="principal" icone={DatabaseZap} enCours={lancer.isPending} disabled={!extractions.data || enCours || lancer.isPending}
            onClick={() => lancer.mutate(undefined, { onSuccess: () => annoncer("Extraction lancée.") })}>
            Lancer une extraction
          </Bouton>
        }
      />
      <div className="flex flex-col gap-3">
        {lancer.isError && <Alerte ton="rouge">{messageErreur(lancer.error)}</Alerte>}
        {/* Toujours présent : les lecteurs d'écran n'annoncent que les changements d'une zone déjà là. */}
        <p role="status" className="flex items-center gap-2">
          {derniere && (
            <>
              {enCours && <LoaderCircle size={16} aria-hidden className="animate-spin text-bleu" />}
              {bilan(derniere)}
            </>
          )}
        </p>
        <Panneau titre="Historique" corps="">
          {extractions.isPending ? (
            <Chargement libelle="Chargement des extractions" />
          ) : extractions.isError ? (
            <EtatErreur message={messageErreur(extractions.error)} reessayer={() => extractions.refetch()} />
          ) : extractions.data.length === 0 ? (
            <EtatVide titre="Aucune extraction" icone={DatabaseZap}>Lancez-en une pour recevoir les premiers cas.</EtatVide>
          ) : (
            <Tableau legende="Historique des extractions" colonnes={["Lancée le", "Par", "Statut", "Terminée le", "Lues", "Cas créés", "Doublons", "Champs suspects", "Erreurs"]}>
              {extractions.data.map((e) => (
                <tr key={e.id} className="align-top">
                  <td className="whitespace-nowrap">{dateHeure(e.lancee_le)}</td>
                  <td>{e.auteur}</td>
                  <td><Etiquette ton={STATUTS[e.statut].ton}>{STATUTS[e.statut].libelle}</Etiquette></td>
                  <td className="whitespace-nowrap">{e.terminee_le ? dateHeure(e.terminee_le) : "—"}</td>
                  <td>{e.consultations_lues}</td>
                  <td>{e.cas_crees}</td>
                  <td>{e.doublons_ignores}</td>
                  <td>{e.champs_suspects}</td>
                  <td className="min-w-60">
                    {e.erreurs.length === 0 ? "Aucune" : (
                      <ul className="flex flex-col gap-1">
                        {e.erreurs.map((x, i) => (
                          <li key={i} className="flex gap-1 text-rouge-fonce">
                            <CircleAlert size={14} aria-hidden className="mt-0.5 shrink-0" />
                            {x.message}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              ))}
            </Tableau>
          )}
        </Panneau>
      </div>
    </>
  );
}
