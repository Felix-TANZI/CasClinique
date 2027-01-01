"use client";

import { BookOpen, Check, CircleAlert, GraduationCap, Minus, Scale, Stethoscope, Target, TrendingUp, X } from "lucide-react";
import type { ReactNode } from "react";
import { Alerte, BoutonLien, Chargement, EnTete, EtatErreur, Etiquette, Jauge, Panneau } from "@/composants/ui";
import type { AnalyseHypothese, Bilan } from "@/contrats";
import { ErreurRequete, messageErreur } from "@/lib/api";
import { COMPETENCES, ERREURS_TYPIQUES, pourcent } from "@/lib/libelles";
import { useBilan } from "@/lib/requetes";
import { CONFIANCES } from "./conclusion";
import { BoutonSeance, nombre } from "./elements";

const CRITERES = { diagnostic: "Diagnostic", differentiels: "Différentiels", examens: "Examens", conduite: "Conduite à tenir" };
const CLASSEMENTS = {
  exact: { texte: "Diagnostic exact", ton: "plein" },
  differentiel: { texte: "Diagnostic proche : c’était un différentiel", ton: "bleu" },
  faux: { texte: "Diagnostic à revoir", ton: "rouge" },
} as const;

export function EcranBilan({ id }: { id: string }) {
  const { data, error, refetch } = useBilan(id);
  if (data) return <VueBilan bilan={data} />;
  if (!error) return <Chargement libelle="Préparation du bilan" />;
  const ouverte = error instanceof ErreurRequete && error.code === "seance_en_cours";
  return (
    <>
      <EtatErreur message={messageErreur(error)} reessayer={ouverte ? undefined : () => void refetch()} />
      <div className="px-3">
        {ouverte ? <BoutonLien href={`/apprenant/seance/${id}`}>Reprendre la séance</BoutonLien> : <BoutonLien href="/apprenant">Retour au tableau de bord</BoutonLien>}
      </div>
    </>
  );
}

function Points({ titre, elements, bon }: { titre: string; elements: string[]; bon: boolean }) {
  if (elements.length === 0) return null;
  const Icone = bon ? Check : X;
  return (
    <div>
      <p className="text-petit font-semibold text-encre-2">{titre}</p>
      <ul>
        {elements.map((e, i) => (
          <li key={i} className="flex gap-1.5">
            <Icone size={14} aria-hidden className={`mt-0.5 shrink-0 ${bon ? "text-bleu" : "text-rouge"}`} />
            <span className="min-w-0 break-words">{e}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const Liste = ({ elements }: { elements: string[] }) =>
  elements.length ? (
    <ul className="list-disc pl-5">
      {elements.map((e, i) => (
        <li key={i}>{e}</li>
      ))}
    </ul>
  ) : (
    <span className="text-encre-2 italic">Aucun</span>
  );

function Rubrique({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-petit font-semibold text-encre-2">{titre}</dt>
      <dd className="break-words whitespace-pre-line">{children}</dd>
    </div>
  );
}

const avecSigne = (n: number) => (n > 0 ? `+${nombre(n)}` : n < 0 ? `−${nombre(-n)}` : "0");

function Hypothese({ analyse: { hypothese, score, pour, contre, proposee } }: { analyse: AnalyseHypothese }) {
  return (
    <li className="border-t border-filet py-2 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">{hypothese}</h3>
        {proposee && <Etiquette ton="bleu">Vous y avez pensé</Etiquette>}
        <span className="ml-auto text-encre-2">Poids total : {avecSigne(score)}</span>
      </div>
      <ul className="mt-1 flex flex-col gap-0.5">
        {[...pour, ...contre].map(({ indice, poids }, i) => (
          <li key={i} className="flex gap-2">
            <span className={`w-8 shrink-0 text-right font-semibold ${poids > 0 ? "text-bleu" : "text-rouge"}`}>{avecSigne(poids)}</span>
            <span className="min-w-0 break-words">
              <span className="sr-only">{poids > 0 ? "Pour : " : "Contre : "}</span>
              {indice}
            </span>
          </li>
        ))}
        {pour.length + contre.length === 0 && <li className="text-encre-2 italic">Aucun indice décisif.</li>}
      </ul>
    </li>
  );
}

export function VueBilan({ bilan }: { bilan: Bilan }) {
  const { reponse, reference } = bilan;
  const classement = CLASSEMENTS[bilan.classement];
  const confiance = CONFIANCES[reponse.confiance as keyof typeof CONFIANCES];

  return (
    <div className="mx-auto max-w-6xl">
      <EnTete
        titre={`Bilan du cas ${bilan.cas_code}`}
        detail={bilan.motif}
        actions={
          <>
            <BoutonLien href="/apprenant">Tableau de bord</BoutonLien>
            <BoutonSeance libelle="Cas suivant" />
          </>
        }
      />
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <Panneau titre="Votre score" icone={Target} className="lg:col-span-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p>
              <span className="text-chiffre font-bold">{nombre(bilan.score)}</span> <span className="text-encre-2">/ 100</span>
            </p>
            <Etiquette ton={classement.ton}>{classement.texte}</Etiquette>
            <p className="text-encre-2">
              {bilan.aides_utilisees === 0
                ? "Aucun indice utilisé"
                : `${bilan.aides_utilisees} indice${bilan.aides_utilisees > 1 ? "s" : ""} utilisé${bilan.aides_utilisees > 1 ? "s" : ""} : −${bilan.points_retires} points`}
            </p>
          </div>
          <div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {bilan.bareme.map((b) => (
              <div key={b.critere} className="flex min-w-0 flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-semibold">{CRITERES[b.critere]}</h3>
                  <span>
                    {nombre(b.points)} / {nombre(b.maximum)}
                  </span>
                </div>
                <Jauge valeur={b.maximum ? b.points / b.maximum : 0} libelle={`Points, ${CRITERES[b.critere]}`} />
                <p>{b.commentaire}</p>
                <Points titre="Acquis" elements={b.acquis} bon />
                <Points titre="Manqué" elements={b.manques} bon={false} />
              </div>
            ))}
          </div>
        </Panneau>

        {bilan.erreurs.length > 0 && (
          <div className="flex flex-col gap-2 lg:col-span-2">
            {bilan.erreurs.map((e, i) => (
              <Alerte key={i} ton="rouge" icone={CircleAlert}>
                <strong>{ERREURS_TYPIQUES[e.type]}.</strong> {e.detail}
              </Alerte>
            ))}
          </div>
        )}

        <Panneau titre="Votre réponse" icone={Stethoscope}>
          <dl className="flex flex-col gap-2">
            <Rubrique titre="Diagnostic">{reponse.diagnostic}</Rubrique>
            <Rubrique titre="Différentiels">
              <Liste elements={reponse.differentiels} />
            </Rubrique>
            <Rubrique titre="Justification">{reponse.justification}</Rubrique>
            {confiance && <Rubrique titre="Confiance">{confiance}</Rubrique>}
          </dl>
        </Panneau>
        <Panneau titre="Réponse de référence" icone={GraduationCap}>
          <dl className="flex flex-col gap-2">
            <Rubrique titre="Diagnostic">{reference.diagnostic}</Rubrique>
            <Rubrique titre="Différentiels">
              <Liste elements={reference.differentiels} />
            </Rubrique>
            <Rubrique titre="Signes de gravité à rechercher">
              <Liste elements={reference.signes_gravite} />
            </Rubrique>
          </dl>
        </Panneau>

        <Panneau titre="Conduite à tenir" icone={Stethoscope}>
          <ul className="flex flex-col gap-2">
            {bilan.conduites_proposees.map(({ id, libelle, attendue }) => {
              const choisie = reponse.conduites.includes(id);
              const [Icone, texte, couleur] =
                attendue && choisie
                  ? ([Check, "Bien choisi", "text-bleu"] as const)
                  : attendue
                    ? ([CircleAlert, "Oublié", "text-rouge"] as const)
                    : choisie
                      ? ([X, "À ne pas faire ici", "text-rouge"] as const)
                      : ([Minus, "Écarté à raison", "text-encre-2"] as const);
              return (
                <li key={id} className="flex gap-2">
                  <Icone size={16} aria-hidden className={`mt-0.5 shrink-0 ${couleur}`} />
                  <span className="min-w-0 break-words">
                    <strong className={couleur}>{texte} : </strong>
                    {libelle}
                  </span>
                </li>
              );
            })}
          </ul>
        </Panneau>
        <div className="flex min-w-0 flex-col gap-3">
          <Panneau titre="Explication et sources" icone={BookOpen}>
            <p className="whitespace-pre-line">{reference.explication}</p>
            <h3 className="mt-3 text-petit font-semibold text-encre-2">Sources</h3>
            {reference.sources.length === 0 ? (
              <p className="text-encre-2 italic">Non disponible</p>
            ) : (
              <ul className="list-disc pl-5">
                {reference.sources.map((s) => (
                  <li key={s.lien + s.titre}>
                    <a href={s.lien} target="_blank" rel="noreferrer" className="break-words text-bleu underline">
                      {s.titre}
                      <span className="sr-only"> (nouvel onglet)</span>
                    </a>{" "}
                    <span className="text-encre-2">
                      {s.organisme}, {s.annee}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panneau>
          <Panneau titre="Votre maîtrise après ce cas" icone={TrendingUp}>
            <ul className="flex flex-col gap-2">
              {bilan.maitrises.map(({ competence, avant, apres }) => (
                <li key={competence}>
                  <p className="mb-1 flex justify-between gap-2">
                    <span>{COMPETENCES[competence]}</span>
                    <span>
                      <span className="sr-only">de </span>
                      {pourcent(avant)} <span aria-hidden>→</span>
                      <span className="sr-only">à</span> <strong className={apres < avant ? "text-rouge" : undefined}>{pourcent(apres)}</strong>
                    </span>
                  </p>
                  <Jauge valeur={apres} libelle={`Maîtrise, ${COMPETENCES[competence]}`} />
                </li>
              ))}
            </ul>
          </Panneau>
        </div>

        {!!bilan.analyse?.length && (
          <Panneau titre="Ce que disent les indices, pour et contre" icone={Scale} className="lg:col-span-2">
            <ul>
              {bilan.analyse.map((a) => (
                <Hypothese key={a.hypothese} analyse={a} />
              ))}
            </ul>
          </Panneau>
        )}
      </div>
    </div>
  );
}
