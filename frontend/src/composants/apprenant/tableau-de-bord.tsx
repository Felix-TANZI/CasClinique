"use client";

import { ArrowRight, ChartNoAxesColumn, Play, Stethoscope } from "lucide-react";
import { Bouton, BoutonLien, Chargement, Difficulte, EnTete, EtatErreur, EtatVide, Etiquette, Panneau } from "@/composants/ui";
import type { Progression } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { COMPETENCES } from "@/lib/libelles";
import { useProgression } from "@/lib/requetes";
import { Historique } from "./historique";
import { useLancerCas } from "./lancer-cas";
import { MesureMaitrise, RepereSeuil } from "./maitrise";

function ProchainCas({ progression }: { progression: Progression }) {
  const { recommandation: cas, seance_en_cours: enCours, historique } = progression;
  const { lancer, enCours: ouverture } = useLancerCas();
  if (!cas && !enCours)
    return (
      <Panneau titre="Cas recommandé" icone={Stethoscope}>
        <EtatVide titre="Aucun cas disponible">De nouveaux cas arrivent dès leur validation par un expert.</EtatVide>
      </Panneau>
    );
  return (
    <Panneau titre={enCours ? "Séance en cours" : "Cas recommandé"} icone={Stethoscope}>
      <div className="grid gap-3">
        {!enCours && historique.length === 0 && (
          <p>Interrogez le patient, demandez les examens utiles, puis proposez un diagnostic : votre premier cas est prêt.</p>
        )}
        {cas && (
          <div className="grid gap-1.5">
            <p className="text-moyen font-semibold">{cas.motif}</p>
            <p className="flex flex-wrap items-center gap-2 text-encre-2">
              {cas.specialite}
              <Difficulte niveau={cas.difficulte} />
              <Etiquette ton="bleu">{COMPETENCES[cas.competence_ciblee]}</Etiquette>
            </p>
            <p>
              <span className="font-semibold">Pourquoi ce cas : </span>
              {cas.raison}
            </p>
          </div>
        )}
        <div>
          {enCours ? (
            <BoutonLien variante="principal" icone={ArrowRight} href={`/apprenant/seance/${enCours}`}>
              Reprendre la séance
            </BoutonLien>
          ) : (
            <Bouton variante="principal" icone={Play} enCours={ouverture} onClick={lancer}>
              Commencer le cas
            </Bouton>
          )}
        </div>
      </div>
    </Panneau>
  );
}

export function TableauDeBord() {
  const { data, error, refetch } = useProgression();
  return (
    <>
      <EnTete titre="Tableau de bord" />
      {data ? (
        <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[auto_1fr]">
          <ProchainCas progression={data} />
          <Panneau titre="Maîtrise par compétence" icone={ChartNoAxesColumn} actions={<RepereSeuil />} corps="" className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <ul className="divide-y divide-filet">
              {data.competences.map((c) => (
                <li key={c.competence} className="grid min-h-12 grid-cols-[8rem_minmax(0,1fr)] items-center gap-3 px-3 py-2">
                  <span>{COMPETENCES[c.competence]}</span>
                  <MesureMaitrise libelle={COMPETENCES[c.competence]} mesure={c} />
                </li>
              ))}
            </ul>
            <p className="border-t border-filet px-3 py-2 text-petit text-encre-2">Estimation, pas une note.</p>
          </Panneau>
          {data.historique.length > 0 && <Historique seances={data.historique} />}
        </div>
      ) : error ? (
        <EtatErreur message={messageErreur(error)} reessayer={() => void refetch()} />
      ) : (
        <Chargement />
      )}
    </>
  );
}
