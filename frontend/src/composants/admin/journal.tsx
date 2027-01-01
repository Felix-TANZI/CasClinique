"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { BoutonIcone, Chargement, EnTete, EtatErreur, EtatVide, Etiquette, Panneau, Selecteur, Tableau } from "@/composants/ui";
import { EvenementAudit } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { dateHeure, ROLES } from "@/lib/libelles";
import { useAudit } from "@/lib/requetes";

const TAILLE = 20;
const ACTIONS: Record<EvenementAudit["action"], string> = {
  connexion: "Connexion",
  extraction: "Extraction",
  correction: "Correction",
  validation: "Validation",
  rejet: "Rejet",
  retour: "Retour d’incohérence",
  export: "Export",
  compte: "Compte",
  specialite: "Spécialité",
};
const ACTEURS: Record<EvenementAudit["role"], string> = { ...ROLES, agent: "Agent COMPUCLINIC" };
const RESULTATS = {
  succes: { libelle: "Succès", ton: "bleu" },
  refus: { libelle: "Refus", ton: "rouge" },
  echec: { libelle: "Échec", ton: "rouge" },
} as const;

export function Journal() {
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const audit = useAudit({ action, page, taille: TAILLE });
  const pages = Math.max(1, Math.ceil((audit.data?.total ?? 0) / TAILLE));

  return (
    <>
      <EnTete
        titre="Journal"
        detail={audit.data && `${audit.data.total} événements`}
        actions={
          <Selecteur libelle="Filtrer par action" libelleMasque value={action} classe="w-52"
            onChange={(e) => {
              setAction(e.target.value);
              setPage(1);
            }}>
            <option value="">Toutes les actions</option>
            {EvenementAudit.shape.action.options.map((a) => <option key={a} value={a}>{ACTIONS[a]}</option>)}
          </Selecteur>
        }
      />
      <Panneau corps="">
        {audit.isPending ? (
          <Chargement libelle="Chargement du journal" />
        ) : audit.isError ? (
          <EtatErreur message={messageErreur(audit.error)} reessayer={() => audit.refetch()} />
        ) : audit.data.elements.length === 0 ? (
          <EtatVide titre="Aucun événement">{action && "Essayez une autre action."}</EtatVide>
        ) : (
          <div aria-busy={audit.isPlaceholderData}>
            <Tableau legende="Journal d’audit" colonnes={["Date", "Acteur", "Rôle", "Action", "Cible", "Résultat"]}>
              {audit.data.elements.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap">{dateHeure(e.date)}</td>
                  <td>{e.acteur}</td>
                  <td>{ACTEURS[e.role]}</td>
                  <td>{ACTIONS[e.action]}</td>
                  <td className="break-all">{e.cible}</td>
                  <td><Etiquette ton={RESULTATS[e.resultat].ton}>{RESULTATS[e.resultat].libelle}</Etiquette></td>
                </tr>
              ))}
            </Tableau>
          </div>
        )}
        {pages > 1 && (
          <nav aria-label="Pages du journal" className="flex items-center justify-end gap-2 border-t border-filet px-3 py-1.5">
            <BoutonIcone cote="haut" libelle="Page précédente" icone={ChevronLeft} disabled={page <= 1} onClick={() => setPage(page - 1)} />
            <span role="status">Page {page} sur {pages}</span>
            <BoutonIcone cote="haut" libelle="Page suivante" icone={ChevronRight} disabled={page >= pages || audit.isPlaceholderData} onClick={() => setPage(page + 1)} />
          </nav>
        )}
      </Panneau>
    </>
  );
}
