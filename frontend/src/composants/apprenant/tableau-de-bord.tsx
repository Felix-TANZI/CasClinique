"use client";

import { ChartNoAxesColumn, History, Stethoscope } from "lucide-react";
import { BoutonLien, Chargement, Difficulte, EnTete, EtatErreur, EtatVide, Etiquette, Panneau } from "@/composants/ui";
import { messageErreur } from "@/lib/api";
import { COMPETENCES } from "@/lib/libelles";
import { useProgression } from "@/lib/requetes";
import { BoutonSeance, ListeCompetences, TableauHistorique } from "./elements";

const ETAPES = [
  "Interrogez le patient et examinez-le : le dossier se remplit au fur et à mesure.",
  "Demandez seulement les examens utiles et notez vos hypothèses.",
  "Bloqué ? Un indice vous aide, mais retire 5 points.",
  "Donnez votre diagnostic et la conduite à tenir : vous recevez un bilan expliqué.",
];

export function TableauDeBord() {
  const { data, error, refetch } = useProgression();
  if (!data) return error ? <EtatErreur message={messageErreur(error)} reessayer={() => void refetch()} /> : <Chargement />;
  const { recommandation: cas, seance_en_cours: enCours, competences, historique } = data;

  return (
    <>
      <EnTete titre="Tableau de bord" />
      <div className="grid gap-3 lg:grid-cols-[3fr_2fr]">
        <div className="flex min-w-0 flex-col gap-3">
          <Panneau titre={enCours ? "Séance en cours" : "Cas recommandé"} icone={Stethoscope}>
            {cas ? (
              <div className="flex flex-col gap-2">
                <p className="text-moyen font-bold">{cas.motif}</p>
                <p className="flex flex-wrap items-center gap-2">
                  <Etiquette>{cas.specialite}</Etiquette>
                  <Difficulte niveau={cas.difficulte} />
                  <span className="text-encre-2">Compétence visée : {COMPETENCES[cas.competence_ciblee]}</span>
                </p>
                <p className="text-encre-2">{cas.raison}</p>
                <div className="mt-1">
                  <BoutonSeance libelle={enCours ? "Reprendre la séance" : "Commencer le cas"} />
                </div>
              </div>
            ) : (
              <EtatVide titre="Aucun cas disponible">Un expert doit d’abord valider un cas. Revenez un peu plus tard.</EtatVide>
            )}
          </Panneau>
          {historique.length === 0 ? (
            <Panneau titre="Comment se déroule une séance">
              <ol className="flex list-decimal flex-col gap-1.5 pl-5">
                {ETAPES.map((etape) => (
                  <li key={etape}>{etape}</li>
                ))}
              </ol>
            </Panneau>
          ) : (
            <Panneau titre="Dernières séances" icone={History} corps="">
              <TableauHistorique historique={historique.slice(0, 5)} />
            </Panneau>
          )}
        </div>
        <Panneau
          titre="Maîtrise par compétence"
          icone={ChartNoAxesColumn}
          actions={<BoutonLien href="/apprenant/progression" variante="discret">Détail</BoutonLien>}
        >
          <ListeCompetences competences={competences} />
        </Panneau>
      </div>
    </>
  );
}
