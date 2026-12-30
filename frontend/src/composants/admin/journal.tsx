"use client";

import { Ban, ChevronLeft, ChevronRight, CircleCheck, CircleX, RotateCw, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { BoutonIcone, Chargement, EnTete, EtatErreur, EtatVide, NonDisponible, Panneau, Selecteur } from "@/composants/ui";
import { EvenementAudit } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { cx } from "@/lib/classes";
import { dateHeure, ROLES } from "@/lib/libelles";
import { useAudit } from "@/lib/requetes";
import { DeuxFormats } from "./commun";

const TAILLE = 20;
const ACTIONS: Record<EvenementAudit["action"], string> = {
  connexion: "Connexion",
  extraction: "Extraction",
  correction: "Correction",
  validation: "Validation",
  rejet: "Rejet",
  retour: "Signalement",
  export: "Export",
  compte: "Compte",
  specialite: "Spécialité",
};
const ACTEURS: Record<EvenementAudit["role"], string> = { ...ROLES, agent: "Agent" };
const RESULTATS: Record<EvenementAudit["resultat"], { libelle: string; icone: LucideIcon }> = {
  succes: { libelle: "Succès", icone: CircleCheck },
  refus: { libelle: "Refus", icone: Ban },
  echec: { libelle: "Échec", icone: CircleX },
};

// Connexion refusée pour un identifiant inconnu : le rôle reçu n'a pas de sens.
const roleActeur = (e: EvenementAudit) => (e.acteur === "inconnu" ? <NonDisponible /> : ACTEURS[e.role]);

const Resultat = ({ resultat }: Pick<EvenementAudit, "resultat">) => {
  const { libelle, icone: Icone } = RESULTATS[resultat];
  return (
    <span className={cx("flex items-center gap-1.5 whitespace-nowrap", resultat === "succes" ? "text-bleu" : "text-rouge")}>
      <Icone size={16} aria-hidden />
      {libelle}
    </span>
  );
};

export function Journal() {
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);
  const audit = useAudit({ action, page, taille: TAILLE });
  const evenements = audit.data?.elements ?? [];
  const pages = Math.max(1, Math.ceil((audit.data?.total ?? 0) / TAILLE));

  return (
    <>
      <EnTete
        titre="Journal"
        detail={audit.data && `${audit.data.total} événement${audit.data.total > 1 ? "s" : ""}`}
        actions={
          <>
            <Selecteur
              libelle="Filtrer par action"
              libelleMasque
              classe="w-44"
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Toutes les actions</option>
              {EvenementAudit.shape.action.options.map((a) => (
                <option key={a} value={a}>
                  {ACTIONS[a]}
                </option>
              ))}
            </Selecteur>
            <BoutonIcone libelle="Actualiser" icone={RotateCw} cote="basGauche" variante="secondaire" enCours={audit.isFetching} onClick={() => void audit.refetch()} />
          </>
        }
      />
      <Panneau corps="p-0">
        {audit.isPending ? (
          <Chargement libelle="Chargement du journal" />
        ) : audit.isError ? (
          <EtatErreur message={messageErreur(audit.error)} reessayer={() => void audit.refetch()} />
        ) : evenements.length === 0 ? (
          <EtatVide titre="Aucun événement">{action && "Choisissez une autre action."}</EtatVide>
        ) : (
          <DeuxFormats
            legende="Événements"
            colonnes={["Date", "Acteur", "Rôle", "Action", "Cible", "Résultat"]}
            lignes={evenements.map((e) => (
              <tr key={e.id}>
                <td className="whitespace-nowrap">{dateHeure(e.date)}</td>
                <td className="max-w-52 truncate font-semibold">{e.acteur}</td>
                <td>{roleActeur(e)}</td>
                <td>{ACTIONS[e.action]}</td>
                <td className="max-w-72 truncate">{e.cible}</td>
                <td>
                  <Resultat resultat={e.resultat} />
                </td>
              </tr>
            ))}
            liste={evenements.map((e) => (
              <li key={e.id} className="px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate">
                    <span className="font-semibold">{ACTIONS[e.action]}</span> {e.cible}
                  </p>
                  <Resultat resultat={e.resultat} />
                </div>
                <p className="truncate text-petit text-encre-2">
                  {dateHeure(e.date)}, {e.acteur}
                  {e.acteur !== "inconnu" && ` (${ACTEURS[e.role]})`}
                </p>
              </li>
            ))}
          />
        )}
        {pages > 1 && (
          <nav aria-label="Pagination" className="flex items-center justify-end gap-1 border-t border-filet px-2 py-1">
            <BoutonIcone libelle="Page précédente" icone={ChevronLeft} cote="haut" disabled={page <= 1} onClick={() => setPage(page - 1)} />
            <span aria-live="polite" className="px-1">
              Page {page} sur {pages}
            </span>
            <BoutonIcone libelle="Page suivante" icone={ChevronRight} cote="haut" disabled={page >= pages} onClick={() => setPage(page + 1)} />
          </nav>
        )}
      </Panneau>
    </>
  );
}
