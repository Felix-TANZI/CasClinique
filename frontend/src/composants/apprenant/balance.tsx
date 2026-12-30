"use client";

import { ArrowLeft, ArrowRight, ChartBar, Scale, Table2 } from "lucide-react";
import { useId, useState } from "react";
import { BoutonIcone, Etiquette, Panneau, Tableau } from "@/composants/ui";
import type { Bilan, IndiceCle } from "@/contrats";
import { cx } from "@/lib/classes";

const UNITE = 14; // Largeur d'un point de poids, en pourcentage ; l'axe est à 50 %.
const position = (valeur: number) => 50 + valeur * UNITE;
const poidsDe = (indice: IndiceCle, hypothese: string) => indice.poids.find((p) => p.hypothese === hypothese)?.valeur ?? null;
export const signe = (valeur: number) => (valeur > 0 ? `+${valeur}` : valeur < 0 ? `−${-valeur}` : "0");
const sens = (valeur: number) => (valeur > 0 ? "soutient" : valeur < 0 ? "contredit" : "neutre");
const normaliser = (nom: string) => nom.trim().toLocaleLowerCase("fr");

function Barre({ valeur, repere }: { valeur: number; repere: number | null }) {
  const pour = valeur > 0;
  const teinte = pour ? "fill-bleu" : "fill-rouge";
  return (
    <svg aria-hidden className="absolute inset-0 size-full">
      {[-3, -2, -1, 1, 2, 3].map((n) => (
        <line key={n} x1={`${position(n)}%`} x2={`${position(n)}%`} y1="0" y2="100%" className="stroke-filet" />
      ))}
      {valeur !== 0 && (
        <>
          <rect
            x={`${Math.min(50, position(valeur))}%`}
            width={`${Math.abs(valeur) * UNITE}%`}
            y="50%"
            height="14"
            rx="4"
            transform="translate(0 -7)"
            className={cx(teinte, "transition-all duration-200")}
          />
          <rect x="50%" width="5" y="50%" height="14" transform={`translate(${pour ? 0 : -5} -7)`} className={teinte} />
        </>
      )}
      <line x1="50%" x2="50%" y1="0" y2="100%" strokeWidth="2" className="stroke-encre" />
      {valeur === 0 && <circle cx="50%" cy="50%" r="5" strokeWidth="2" className="fill-bord stroke-white" />}
      {repere !== null && repere !== valeur && (
        <circle cx={`${position(repere)}%`} cy="50%" r="4" strokeWidth="2" className="fill-white stroke-encre" />
      )}
      <text
        x={`${position(valeur)}%`}
        y="50%"
        dy="4"
        dx={valeur < 0 ? -5 : valeur > 0 ? 5 : 9}
        textAnchor={valeur < 0 ? "end" : "start"}
        strokeWidth="3"
        className="fill-encre stroke-white text-petit font-bold [paint-order:stroke]"
      >
        {signe(valeur)}
      </text>
    </svg>
  );
}

function TableauPoids({ indices, hypotheses }: { indices: IndiceCle[]; hypotheses: string[] }) {
  return (
    <Tableau
      legende="Poids de chaque indice pour chaque hypothèse"
      colonnes={["Indice", ...hypotheses.map((h) => <span key={h} className="block min-w-24 whitespace-normal">{h}</span>)]}
    >
      {indices.map((indice) => (
        <tr key={indice.id}>
          <th scope="row" className="min-w-40 border-t border-filet px-3 py-1.5 font-normal">
            {indice.libelle}
          </th>
          {hypotheses.map((h) => {
            const valeur = poidsDe(indice, h);
            return <td key={h}>{valeur === null ? "Non disponible" : `${signe(valeur)} ${sens(valeur)}`}</td>;
          })}
        </tr>
      ))}
    </Tableau>
  );
}

export function BalanceIndices({ bilan }: { bilan: Bilan }) {
  const { reference, reponse, classement } = bilan;
  const { diagnostic, indices_cles: indices } = reference;
  const hypotheses = [diagnostic, ...reference.differentiels];
  const [choisie, setChoisie] = useState(diagnostic);
  const [enTableau, setEnTableau] = useState(false);
  const groupe = useId();
  const proposee =
    classement === "exact" ? diagnostic : hypotheses.find((h) => normaliser(h) === normaliser(reponse.diagnostic));
  const compte = (h: string, test: (v: number) => boolean) => indices.filter((i) => test(poidsDe(i, h) ?? 0)).length;

  return (
    <Panneau
      titre="Balance des indices"
      icone={Scale}
      corps=""
      actions={
        <BoutonIcone
          libelle={enTableau ? "Voir la balance" : "Voir en tableau"}
          icone={enTableau ? ChartBar : Table2}
          cote="basGauche"
          onClick={() => setEnTableau(!enTableau)}
        />
      }
    >
      {enTableau ? (
        <TableauPoids indices={indices} hypotheses={hypotheses} />
      ) : (
        <div className="md:grid md:grid-cols-[17rem_minmax(0,1fr)]">
          <fieldset className="min-w-0 border-filet p-2 max-md:border-b md:border-r">
            <legend className="sr-only">Hypothèse à peser</legend>
            {hypotheses.map((h) => (
              <label
                key={h}
                className={cx(
                  "relative flex min-h-11 cursor-pointer flex-col justify-center rounded-commande border px-2 py-1 has-focus-visible:outline-2 has-focus-visible:outline-bleu",
                  h === choisie ? "border-bleu bg-bleu-pale" : "border-transparent hover:bg-fond",
                )}
              >
                <input type="radio" name={groupe} checked={h === choisie} onChange={() => setChoisie(h)} className="sr-only" />
                <span className={h === choisie ? "font-semibold" : undefined}>{h}</span>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-petit text-encre-2">
                  {compte(h, (v) => v > 0)} pour, {compte(h, (v) => v < 0)} contre
                  {h === diagnostic && <Etiquette ton="plein">Référence</Etiquette>}
                  {h === proposee && <Etiquette ton="bleu">Votre réponse</Etiquette>}
                </span>
              </label>
            ))}
          </fieldset>
          <div className="min-w-0 p-3">
            <h3 aria-live="polite" className="mb-2 font-semibold">
              <span className="sr-only">Indices pesés pour : </span>
              {choisie}
            </h3>
            <div aria-hidden className="grid text-petit font-semibold sm:grid-cols-2 sm:gap-3">
              <div className="grid grid-cols-2 sm:col-start-2">
                <span className="flex items-center justify-end gap-1 pr-2 text-rouge">
                  <ArrowLeft size={12} /> Contredit
                </span>
                <span className="flex items-center gap-1 pl-2 text-bleu">
                  Soutient <ArrowRight size={12} />
                </span>
              </div>
            </div>
            <ul aria-label={`Indices pesés pour ${choisie}`}>
              {indices.map((indice) => {
                const valeur = poidsDe(indice, choisie);
                return (
                  <li key={indice.id} className="grid border-b border-filet last:border-0 max-sm:py-1.5 sm:grid-cols-2 sm:gap-3">
                    <span className="self-center sm:py-2">{indice.libelle}</span>
                    {valeur === null ? (
                      <span className="self-center text-center text-encre-2 italic">Non disponible</span>
                    ) : (
                      <div className="relative min-h-6">
                        <span className="sr-only">{`${signe(valeur)}, ${sens(valeur)}`}</span>
                        <Barre valeur={valeur} repere={choisie === diagnostic ? null : poidsDe(indice, diagnostic)} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {choisie !== diagnostic && (
              <p className="mt-2 flex items-center gap-1.5 text-petit text-encre-2">
                <span aria-hidden className="size-2.5 shrink-0 rounded-full border-2 border-encre bg-white" />
                Poids du même indice pour le diagnostic de référence
              </p>
            )}
            {!proposee && (
              <p className="mt-2 text-petit text-encre-2">Votre réponse, « {reponse.diagnostic} », ne figure pas parmi les hypothèses pesées.</p>
            )}
          </div>
        </div>
      )}
    </Panneau>
  );
}
