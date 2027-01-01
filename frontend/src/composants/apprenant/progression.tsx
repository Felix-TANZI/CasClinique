"use client";

import { ChartNoAxesColumn, CircleAlert, History, LineChart as IconeCourbe, Microscope } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Chargement, EnTete, EtatErreur, EtatVide, Panneau, Tableau } from "@/composants/ui";
import { Competence, type Progression } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { COMPETENCES, ERREURS_TYPIQUES, PALIERS, dateCourte, pourcent } from "@/lib/libelles";
import { useProgression } from "@/lib/requetes";
import { BoutonSeance, ListeCompetences, TableauHistorique, nombre } from "./elements";

// Dessinée seulement après le chargement, donc dans le navigateur : la politique de sécurité refuse les styles du HTML servi.
function CourbeScores({ historique }: { historique: Progression["historique"] }) {
  const points = historique.toReversed().map((s, i) => ({ rang: i + 1, score: s.score, cas: s.cas_code, date: dateCourte(s.terminee_le) }));
  return (
    <div role="img" aria-label={`Scores des ${points.length} séances, de la plus ancienne à la plus récente : ${points.map((p) => nombre(p.score)).join(", ")}`}>
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} accessibilityLayer={false}>
          <CartesianGrid stroke="var(--color-filet)" vertical={false} />
          <XAxis dataKey="rang" stroke="var(--color-encre-2)" fontSize={12} tickLine={false} />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} width={32} stroke="var(--color-encre-2)" fontSize={12} tickLine={false} axisLine={false} />
          <Tooltip
            isAnimationActive={false}
            formatter={(valeur) => [`${nombre(Number(valeur))} / 100`, "Score"]}
            labelFormatter={(rang) => {
              const p = points[Number(rang) - 1];
              return p ? `${p.cas}, ${p.date}` : "";
            }}
          />
          <Line dataKey="score" stroke="var(--color-bleu)" strokeWidth={2} dot={{ r: 4, fill: "var(--color-bleu)" }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function MaitrisesParPathologie({ maitrises }: { maitrises: Progression["maitrises"] }) {
  const pathologies = [...new Set(maitrises.map((m) => m.pathologie))];
  return (
    <Tableau legende="Maîtrise par pathologie et par compétence" colonnes={["Pathologie", ...Competence.options.map((c) => COMPETENCES[c])]}>
      {pathologies.map((p) => (
        <tr key={p}>
          <th scope="row" className="border-t border-filet px-3 py-1.5 font-semibold">
            {p}
          </th>
          {Competence.options.map((c) => {
            const m = maitrises.find((x) => x.pathologie === p && x.competence === c);
            return (
              <td key={c} className="whitespace-nowrap">
                {!m || m.palier === "non_evalue" ? (
                  <span className="text-encre-2">{PALIERS.non_evalue}</span>
                ) : (
                  <>
                    <strong>{pourcent(m.maitrise)}</strong> <span className={m.palier === "a_travailler" ? "text-rouge" : "text-encre-2"}>{PALIERS[m.palier]}</span>
                  </>
                )}
              </td>
            );
          })}
        </tr>
      ))}
    </Tableau>
  );
}

export function PageProgression() {
  const { data, error, refetch } = useProgression();
  if (!data) return error ? <EtatErreur message={messageErreur(error)} reessayer={() => void refetch()} /> : <Chargement />;
  const { historique, competences, maitrises, erreurs } = data;

  return (
    <>
      <EnTete titre="Progression" detail={historique.length > 0 && `${historique.length} séance${historique.length > 1 ? "s" : ""} terminée${historique.length > 1 ? "s" : ""}`} />
      {historique.length === 0 ? (
        <Panneau>
          <EtatVide titre="Rien à mesurer pour l’instant" icone={ChartNoAxesColumn}>
            <p className="mb-3">Terminez une première séance : vos résultats s’afficheront ici.</p>
            <BoutonSeance libelle={data.seance_en_cours ? "Reprendre la séance" : "Commencer un cas"} />
          </EtatVide>
        </Panneau>
      ) : (
        <div className="grid items-start gap-3 lg:grid-cols-2">
          <Panneau titre="Maîtrise par compétence" icone={ChartNoAxesColumn}>
            <ListeCompetences competences={competences} />
          </Panneau>
          <div className="flex min-w-0 flex-col gap-3">
            <Panneau titre="Scores" icone={IconeCourbe}>
              {historique.length > 1 ? <CourbeScores historique={historique} /> : <p className="text-encre-2">La courbe apparaîtra dès la deuxième séance.</p>}
            </Panneau>
            <Panneau titre="Erreurs typiques" icone={CircleAlert}>
              {erreurs.length === 0 ? (
                <p className="text-encre-2">Aucune erreur typique relevée.</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {erreurs.map((e) => (
                    <li key={e.type} className="flex justify-between gap-2">
                      <span>{ERREURS_TYPIQUES[e.type]}</span>
                      <strong>{e.nombre} fois</strong>
                    </li>
                  ))}
                </ul>
              )}
            </Panneau>
          </div>
          <Panneau titre="Maîtrise par pathologie" icone={Microscope} corps="" className="lg:col-span-2">
            <MaitrisesParPathologie maitrises={maitrises} />
          </Panneau>
          <Panneau titre="Historique" icone={History} corps="" className="lg:col-span-2">
            <TableauHistorique historique={historique} />
          </Panneau>
        </div>
      )}
    </>
  );
}
