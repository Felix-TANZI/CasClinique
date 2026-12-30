"use client";

import { ChartLine, CircleAlert, Grid3x3, Table2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { BoutonIcone, BoutonLien, Chargement, EnTete, EtatErreur, EtatVide, Panneau, Tableau } from "@/composants/ui";
import { Competence, type Progression } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { COMPETENCES, dateCourte, ERREURS_TYPIQUES } from "@/lib/libelles";
import { useProgression } from "@/lib/requetes";
import { MesureMaitrise, RepereSeuil } from "./maitrise";

const Courbe = dynamic(() => import("./courbe-scores"), { ssr: false, loading: () => <Chargement /> });

export function Matrice({ maitrises }: { maitrises: Progression["maitrises"] }) {
  const pathologies = [...new Set(maitrises.map((m) => m.pathologie))];
  const cellule = (pathologie: string, competence: Competence) => {
    const mesure = maitrises.find((m) => m.pathologie === pathologie && m.competence === competence);
    return (
      <MesureMaitrise
        libelle={`${COMPETENCES[competence]}, ${pathologie}`}
        mesure={mesure ?? { maitrise: 0, palier: "non_evalue", observations: 0 }}
      />
    );
  };
  return (
    <Panneau titre="Maîtrise par pathologie" icone={Grid3x3} actions={<RepereSeuil />} corps="">
      <div className="max-lg:hidden">
        <Tableau legende="Maîtrise par pathologie et par compétence" colonnes={["Pathologie", ...Competence.options.map((c) => COMPETENCES[c])]}>
          {pathologies.map((p) => (
            <tr key={p}>
              <th scope="row" className="w-48 border-t border-filet px-3 py-1.5 font-semibold">
                {p}
              </th>
              {Competence.options.map((c) => <td key={c}>{cellule(p, c)}</td>)}
            </tr>
          ))}
        </Tableau>
      </div>
      <ul className="divide-y divide-filet lg:hidden">
        {pathologies.map((p) => (
          <li key={p} className="px-3 py-2">
            <h3 className="mb-1 font-semibold">{p}</h3>
            <ul>
              {Competence.options.map((c) => (
                <li key={c} className="grid min-h-9 grid-cols-[8rem_minmax(0,1fr)] items-center gap-3 py-1">
                  <span className="text-encre-2">{COMPETENCES[c]}</span>
                  {cellule(p, c)}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </Panneau>
  );
}

function Scores({ historique }: { historique: Progression["historique"] }) {
  const [enTableau, setEnTableau] = useState(false);
  const points = [...historique].reverse().map((s, i) => ({ ...s, rang: i + 1 }));
  const seul = points.length < 2;
  return (
    <Panneau
      titre="Évolution des scores"
      icone={ChartLine}
      corps={enTableau ? "" : "p-3"}
      actions={
        !seul && (
          <BoutonIcone
            libelle={enTableau ? "Voir la courbe" : "Voir en tableau"}
            icone={enTableau ? ChartLine : Table2}
            cote="basGauche"
            onClick={() => setEnTableau(!enTableau)}
          />
        )
      }
    >
      {seul ? (
        <p>
          Premier score : <strong>{Math.round(points[0]?.score ?? 0)} / 100</strong>. La courbe commence au deuxième cas.
        </p>
      ) : enTableau ? (
        <Tableau legende="Score de chaque cas" colonnes={["Date", "Cas", "Pathologie", "Score"]}>
          {points.map((p) => (
            <tr key={p.seance_id}>
              <td className="whitespace-nowrap">{dateCourte(p.terminee_le)}</td>
              <td className="whitespace-nowrap">{p.cas_code}</td>
              <td>{p.pathologie}</td>
              <td className="whitespace-nowrap">{Math.round(p.score)} / 100</td>
            </tr>
          ))}
        </Tableau>
      ) : (
        <Courbe points={points} />
      )}
    </Panneau>
  );
}

function ErreursFrequentes({ erreurs }: { erreurs: Progression["erreurs"] }) {
  const maximum = Math.max(1, ...erreurs.map((e) => e.nombre));
  return (
    <Panneau titre="Erreurs typiques" icone={CircleAlert}>
      {erreurs.length ? (
        <ul className="grid gap-3">
          {erreurs.map((e) => (
            <li key={e.type} className="grid gap-1">
              <span className="flex justify-between gap-2">
                {ERREURS_TYPIQUES[e.type]}
                <span className="text-encre-2">{e.nombre} fois</span>
              </span>
              <svg aria-hidden width="100%" height="8">
                <rect width={`${(100 * e.nombre) / maximum}%`} height="8" rx="4" className="fill-rouge" />
                <rect width="4" height="8" className="fill-rouge" />
              </svg>
            </li>
          ))}
        </ul>
      ) : (
        <p>Aucune erreur typique relevée.</p>
      )}
    </Panneau>
  );
}

export function VueProgression() {
  const { data, error, refetch } = useProgression();
  return (
    <>
      <EnTete titre="Progression" detail="Estimation, pas une note" />
      {!data ? (
        error ? <EtatErreur message={messageErreur(error)} reessayer={() => void refetch()} /> : <Chargement />
      ) : data.historique.length === 0 ? (
        <Panneau>
          <EtatVide titre="Pas encore évalué">
            <p className="mb-3">Terminez un premier cas pour voir votre progression.</p>
            <BoutonLien variante="principal" href="/apprenant">Voir le tableau de bord</BoutonLien>
          </EtatVide>
        </Panneau>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
          <Matrice maitrises={data.maitrises} />
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Scores historique={data.historique} />
            <ErreursFrequentes erreurs={data.erreurs} />
          </div>
        </div>
      )}
    </>
  );
}
