"use client";

import { Play } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bouton, Difficulte, Etiquette, Jauge, Tableau, useAvis } from "@/composants/ui";
import type { Palier, Progression } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { COMPETENCES, PALIERS, dateCourte, pourcent } from "@/lib/libelles";
import { useDemarrerSeance } from "@/lib/requetes";

export const nombre = (valeur: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(valeur);

const TONS = { non_evalue: "neutre", a_travailler: "rouge", en_cours: "bleu", acquis: "plein" } as const;
export const EtiquettePalier = ({ palier }: { palier: Palier }) => <Etiquette ton={TONS[palier]}>{PALIERS[palier]}</Etiquette>;

// Le serveur rend la séance déjà ouverte s'il y en a une : le même bouton commence et reprend.
export function BoutonSeance({ libelle }: { libelle: string }) {
  const routeur = useRouter();
  const annoncer = useAvis();
  const demarrer = useDemarrerSeance();
  return (
    <Bouton
      variante="principal"
      icone={Play}
      enCours={demarrer.isPending || demarrer.isSuccess}
      onClick={() =>
        demarrer.mutate(undefined, {
          onSuccess: (seance) => routeur.push(`/apprenant/seance/${seance.id}`),
          onError: (e) => annoncer(messageErreur(e), "erreur"),
        })
      }
    >
      {libelle}
    </Bouton>
  );
}

export function ListeCompetences({ competences }: { competences: Progression["competences"] }) {
  return (
    <ul className="flex flex-col gap-3">
      {competences.map(({ competence, maitrise, palier, observations }) => (
        <li key={competence} className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{COMPETENCES[competence]}</span>
            <span className="ml-auto flex items-center gap-2">
              {palier !== "non_evalue" && <span>{pourcent(maitrise)}</span>}
              <EtiquettePalier palier={palier} />
            </span>
          </div>
          {palier !== "non_evalue" && <Jauge valeur={maitrise} libelle={`Maîtrise, ${COMPETENCES[competence]}`} ton={palier === "a_travailler" ? "rouge" : "bleu"} />}
          <p className="text-petit text-encre-2">
            {observations === 0 ? "Aucune observation" : `${observations} observation${observations > 1 ? "s" : ""}`}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function TableauHistorique({ historique }: { historique: Progression["historique"] }) {
  return (
    <Tableau legende="Séances terminées" colonnes={["Date", "Cas", "Pathologie", "Spécialité", "Difficulté", "Score", "Bilan"]}>
      {historique.map((s) => (
        <tr key={s.seance_id}>
          <td className="whitespace-nowrap">{dateCourte(s.terminee_le)}</td>
          <td className="whitespace-nowrap">{s.cas_code}</td>
          <td>{s.pathologie}</td>
          <td>{s.specialite}</td>
          <td>
            <Difficulte niveau={s.difficulte} />
          </td>
          <td className="font-semibold whitespace-nowrap">{nombre(s.score)} / 100</td>
          <td>
            <Link href={`/apprenant/seance/${s.seance_id}/bilan`} className="font-semibold text-bleu underline">
              Revoir<span className="sr-only"> le bilan du cas {s.cas_code}</span>
            </Link>
          </td>
        </tr>
      ))}
    </Tableau>
  );
}
