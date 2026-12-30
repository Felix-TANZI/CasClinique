"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CircleCheck, CircleX, DatabaseZap, LoaderCircle, TriangleAlert, type LucideIcon } from "lucide-react";
import { useEffect, useRef, type ComponentProps } from "react";
import { Bouton, Chargement, EnTete, EtatErreur, EtatVide, Etiquette, Panneau, useAvis } from "@/composants/ui";
import type { Extraction } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { dateHeure } from "@/lib/libelles";
import { useExtractions, useLancerExtraction } from "@/lib/requetes";
import { DeuxFormats } from "./commun";

const STATUTS: Record<Extraction["statut"], { libelle: string; ton: ComponentProps<typeof Etiquette>["ton"]; icone: LucideIcon }> = {
  en_cours: { libelle: "En cours", ton: "neutre", icone: LoaderCircle },
  reussie: { libelle: "Réussie", ton: "bleu", icone: CircleCheck },
  partielle: { libelle: "Partielle", ton: "rouge", icone: TriangleAlert },
  echouee: { libelle: "Échouée", ton: "rouge", icone: CircleX },
};
const MESURES = [
  ["consultations_lues", "Consultations lues"],
  ["cas_crees", "Cas créés"],
  ["doublons_ignores", "Doublons ignorés"],
  ["champs_suspects", "Champs suspects"],
] as const;

const Statut = ({ statut }: Pick<Extraction, "statut">) => {
  const { libelle, ton, icone } = STATUTS[statut];
  return (
    <Etiquette ton={ton} icone={icone}>
      {libelle}
    </Etiquette>
  );
};

const EnAttente = () => <span className="whitespace-nowrap text-encre-2">En attente</span>;

function Erreurs({ statut, erreurs }: Pick<Extraction, "statut" | "erreurs">) {
  if (statut === "en_cours") return <EnAttente />;
  if (!erreurs.length) return <span className="text-encre-2">Aucune</span>;
  return (
    <details>
      <summary className="font-semibold whitespace-nowrap text-rouge">
        {erreurs.length} erreur{erreurs.length > 1 && "s"}
      </summary>
      <ul className="mt-1 flex flex-col gap-1">
        {erreurs.map((e, i) => (
          <li key={i}>
            {e.message} <span className="text-petit text-encre-2">({e.code})</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

// Prévient et rafraîchit les autres écrans quand une extraction suivie se termine.
function useFinExtraction(extractions: Extraction[] | undefined) {
  const suivies = useRef(new Set<string>());
  const client = useQueryClient();
  const annoncer = useAvis();
  useEffect(() => {
    for (const { id, statut, cas_crees } of extractions ?? []) {
      if (statut === "en_cours") suivies.current.add(id);
      else if (suivies.current.delete(id)) {
        if (statut === "echouee") annoncer("L’extraction a échoué", "erreur");
        else annoncer(`Extraction terminée, ${cas_crees} cas créé${cas_crees > 1 ? "s" : ""}`);
        for (const cle of ["cas", "specialites", "audit"]) void client.invalidateQueries({ queryKey: [cle] });
      }
    }
  }, [extractions, client, annoncer]);
}

export function Extractions() {
  const extractions = useExtractions();
  const lancer = useLancerExtraction();
  const annoncer = useAvis();
  useFinExtraction(extractions.data);
  const triees = [...(extractions.data ?? [])].sort((a, b) => b.lancee_le.localeCompare(a.lancee_le));
  const active = triees.some((e) => e.statut === "en_cours");
  const mesure = (e: Extraction, cle: (typeof MESURES)[number][0]) => (e.statut === "en_cours" ? <EnAttente /> : e[cle]);

  return (
    <>
      <EnTete
        titre="Extractions"
        actions={
          <Bouton
            variante="principal"
            icone={DatabaseZap}
            enCours={lancer.isPending || active}
            disabled={!extractions.data}
            onClick={() => lancer.mutate(undefined, { onError: (e) => annoncer(messageErreur(e), "erreur") })}
          >
            {active ? "Extraction en cours" : "Lancer une extraction"}
          </Bouton>
        }
      />
      <Panneau corps="p-0">
        {extractions.isPending ? (
          <Chargement libelle="Chargement de l’historique" />
        ) : extractions.isError ? (
          <EtatErreur message={messageErreur(extractions.error)} reessayer={() => void extractions.refetch()} />
        ) : triees.length === 0 ? (
          <EtatVide titre="Aucune extraction" icone={DatabaseZap}>
            L’agent lit les consultations anonymisées et crée des cas à vérifier.
          </EtatVide>
        ) : (
          <DeuxFormats
            legende="Historique des extractions"
            colonnes={["État", "Lancée le", "Terminée le", "Par", ...MESURES.map(([, libelle]) => libelle), "Erreurs"]}
            lignes={triees.map((e) => (
              <tr key={e.id} className="align-top">
                <td>
                  <Statut statut={e.statut} />
                </td>
                <td className="whitespace-nowrap">{dateHeure(e.lancee_le)}</td>
                <td className="whitespace-nowrap">{e.terminee_le ? dateHeure(e.terminee_le) : <EnAttente />}</td>
                <td>{e.auteur}</td>
                {MESURES.map(([cle]) => (
                  <td key={cle}>{mesure(e, cle)}</td>
                ))}
                <td>
                  <Erreurs statut={e.statut} erreurs={e.erreurs} />
                </td>
              </tr>
            ))}
            liste={triees.map((e) => (
              <li key={e.id} className="flex flex-col gap-1.5 px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{dateHeure(e.lancee_le)}</span>
                  <Statut statut={e.statut} />
                </div>
                <p className="text-petit text-encre-2">
                  {e.auteur}
                  {e.terminee_le && `, terminée le ${dateHeure(e.terminee_le)}`}
                </p>
                <dl className="grid grid-cols-2 gap-x-4 text-petit">
                  {MESURES.map(([cle, libelle]) => (
                    <div key={cle} className="flex justify-between gap-2">
                      <dt className="text-encre-2">{libelle}</dt>
                      <dd className="font-semibold">{mesure(e, cle)}</dd>
                    </div>
                  ))}
                </dl>
                {e.erreurs.length > 0 && <Erreurs statut={e.statut} erreurs={e.erreurs} />}
              </li>
            ))}
          />
        )}
      </Panneau>
    </>
  );
}
