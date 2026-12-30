"use client";

import {
  ArrowRight,
  BookOpen,
  Check,
  CircleAlert,
  ClipboardCheck,
  ExternalLink,
  Gauge,
  MessageSquareText,
  Minus,
  Play,
  ShieldAlert,
  Target,
  TrendingUp,
  X,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Alerte, Bouton, BoutonLien, Chargement, EnTete, EtatErreur, Etiquette, Jauge, Panneau } from "@/composants/ui";
import type { Bilan } from "@/contrats";
import { ErreurRequete, messageErreur } from "@/lib/api";
import { COMPETENCES, CONFIANCES, ERREURS_TYPIQUES, pourcent } from "@/lib/libelles";
import { useBilan, useProgression } from "@/lib/requetes";
import { BalanceIndices } from "./balance";
import { useLancerCas } from "./lancer-cas";
import { RepereSeuil, SEUIL } from "./maitrise";

type LigneBareme = Bilan["bareme"][number];
const CRITERES: Record<LigneBareme["critere"], string> = {
  diagnostic: "Diagnostic",
  differentiels: "Diagnostics différentiels",
  examens: "Examens",
  conduite: "Conduite à tenir",
};
const CLASSEMENTS = {
  exact: { libelle: "Exact", ton: "plein", icone: Check },
  differentiel: { libelle: "Différentiel", ton: "bleu", icone: Minus },
  faux: { libelle: "Faux", ton: "rouge", icone: X },
} as const;
const nombre = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

function lireConfiance(confiance: number, classement: Bilan["classement"]) {
  const elevee = confiance >= 3;
  if (classement === "exact") return elevee ? "Confiance justifiée." : "Diagnostic juste : ce raisonnement mérite plus de confiance.";
  return elevee ? "Confiance trop élevée : cherchez ce qui contredit l’hypothèse." : "Le doute était fondé.";
}

function Verdict({ bilan }: { bilan: Bilan }) {
  const { libelle, ton, icone } = CLASSEMENTS[bilan.classement];
  const { confiance, diagnostic, differentiels } = bilan.reponse;
  return (
    <Panneau titre="Diagnostic" icone={Target} corps="">
      <dl className="grid divide-filet max-md:divide-y md:grid-cols-3 md:divide-x [&_dt]:mb-1 [&_dt]:text-petit [&_dt]:text-encre-2 [&>div]:p-3">
        <div>
          <dt>Votre diagnostic</dt>
          <dd className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{diagnostic}</span>
            <Etiquette ton={ton} icone={icone}>{libelle}</Etiquette>
          </dd>
          <dd className="mt-1 text-petit text-encre-2">
            {differentiels.length ? `Aussi envisagés : ${differentiels.join(", ")}` : "Aucun différentiel proposé"}
          </dd>
        </div>
        <div>
          <dt>Référence</dt>
          <dd className="font-semibold">{bilan.reference.diagnostic}</dd>
        </div>
        <div>
          <dt>Confiance déclarée</dt>
          <dd className="flex items-center gap-2">
            <svg aria-hidden width="46" height="10">
              {[1, 2, 3, 4].map((n) => (
                <rect key={n} x={(n - 1) * 12 + 0.5} y="0.5" width="9" height="9" rx="2" className={n <= confiance ? "fill-bleu stroke-bleu" : "fill-white stroke-bord"} />
              ))}
            </svg>
            <span className="font-semibold">{CONFIANCES[confiance - 1]} ({confiance} sur 4)</span>
          </dd>
          <dd className="mt-1">{lireConfiance(confiance, bilan.classement)}</dd>
        </div>
      </dl>
    </Panneau>
  );
}

function Liste({ titre, icone: Icone, ton, elements }: { titre: string; icone: LucideIcon; ton: "bleu" | "rouge"; elements: string[] }) {
  if (!elements.length) return null;
  return (
    <div>
      <h4 className="text-petit text-encre-2">{titre}</h4>
      <ul>
        {elements.map((e) => (
          <li key={e} className="flex gap-1.5 py-0.5">
            <Icone size={14} aria-hidden className={`mt-[3px] shrink-0 ${ton === "bleu" ? "text-bleu" : "text-rouge"}`} />
            {e}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Critere({ critere, children }: { critere: LigneBareme; children?: ReactNode }) {
  return (
    <div className="grid content-start gap-1.5 p-3">
      <h3 className="font-semibold">{CRITERES[critere.critere]}</h3>
      <p>{critere.commentaire}</p>
      {children ?? (
        <>
          <Liste titre="Acquis" icone={Check} ton="bleu" elements={critere.acquis} />
          <Liste titre="Manqué" icone={CircleAlert} ton="rouge" elements={critere.manques} />
        </>
      )}
    </div>
  );
}

function Commentaires({ bilan }: { bilan: Bilan }) {
  const conduites = bilan.conduites_proposees;
  const choisie = (id: string) => bilan.reponse.conduites.includes(id);
  const libelles = (test: (c: (typeof conduites)[number]) => boolean) => conduites.filter(test).map((c) => c.libelle);
  const conduite = bilan.bareme.find((c) => c.critere === "conduite");
  return (
    <Panneau titre="Commentaires" icone={MessageSquareText} corps="">
      <div className="grid divide-filet max-md:divide-y md:grid-cols-3 md:divide-x">
        {bilan.bareme.filter((c) => c !== conduite).map((c) => <Critere key={c.critere} critere={c} />)}
      </div>
      {conduite && (
        <div className="border-t border-filet">
          <Critere critere={conduite}>
            <Liste titre="Attendues et choisies" icone={Check} ton="bleu" elements={libelles((c) => c.attendue && choisie(c.id))} />
            <Liste titre="Choisies à tort" icone={X} ton="rouge" elements={libelles((c) => !c.attendue && choisie(c.id))} />
            <Liste titre="Oubliées" icone={CircleAlert} ton="rouge" elements={libelles((c) => c.attendue && !choisie(c.id))} />
          </Critere>
        </div>
      )}
    </Panneau>
  );
}

function Raisonnement({ bilan }: { bilan: Bilan }) {
  return (
    <Panneau titre="Raisonnement" icone={ClipboardCheck} corps="">
      <div className="grid divide-filet max-md:divide-y md:grid-cols-2 md:divide-x [&_h3]:mb-1 [&_h3]:font-semibold [&>div]:p-3">
        <div>
          <h3>Votre justification</h3>
          <p className="break-words whitespace-pre-wrap">{bilan.reponse.justification}</p>
        </div>
        <div>
          <h3>Explication de référence</h3>
          <p className="whitespace-pre-wrap">{bilan.reference.explication}</p>
        </div>
      </div>
    </Panneau>
  );
}

function Erreurs({ erreurs }: { erreurs: Bilan["erreurs"] }) {
  return (
    <Panneau titre="Erreurs typiques" icone={CircleAlert} corps="">
      {erreurs.length ? (
        <ul className="divide-y divide-filet">
          {erreurs.map((e) => (
            <li key={`${e.type}-${e.detail}`} className="px-3 py-2">
              <h3 className="font-semibold">{ERREURS_TYPIQUES[e.type]}</h3>
              <p>{e.detail}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-1.5 p-3">
          <Check size={16} aria-hidden className="text-bleu" />
          Aucune erreur typique relevée.
        </p>
      )}
    </Panneau>
  );
}

function Score({ bilan }: { bilan: Bilan }) {
  const { aides_utilisees: aides, points_retires: retires } = bilan;
  return (
    <Panneau titre="Score" icone={Gauge} corps="">
      <ul className="[&>li]:flex [&>li]:min-h-9 [&>li]:items-center [&>li]:gap-3 [&>li]:border-b [&>li]:border-filet [&>li]:px-3 [&>li:last-child]:border-0">
        {bilan.bareme.map((c) => (
          <li key={c.critere}>
            <span className="w-40 shrink-0">{CRITERES[c.critere]}</span>
            <span className="flex min-w-0 flex-1">
              <Jauge valeur={c.maximum ? c.points / c.maximum : 0} libelle={CRITERES[c.critere]} />
            </span>
            <span className="w-16 shrink-0 text-right whitespace-nowrap">
              {nombre.format(c.points)} / {c.maximum}
            </span>
          </li>
        ))}
        <li>
          <span className="flex-1">{aides ? `Points retirés, ${aides} indice${aides > 1 ? "s" : ""} utilisé${aides > 1 ? "s" : ""}` : "Aucun indice utilisé"}</span>
          <span className={retires ? "font-semibold text-rouge" : undefined}>{retires ? `−${retires}` : "0"}</span>
        </li>
        <li className="font-semibold">
          <span className="flex-1">Total</span>
          <span>{nombre.format(bilan.score)} / 100</span>
        </li>
      </ul>
    </Panneau>
  );
}

function Maitrises({ maitrises, premiere }: { maitrises: Bilan["maitrises"]; premiere: boolean }) {
  const x = (v: number) => `${4 + v * 92}%`;
  const baisse = (avant: number, apres: number) => !premiere && Math.round(apres * 100) < Math.round(avant * 100);
  return (
    <Panneau titre="Maîtrise avant et après" icone={TrendingUp} actions={<RepereSeuil />} corps="">
      <ul className="divide-y divide-filet">
        {maitrises.map(({ competence, avant, apres }) => (
          <li key={competence} className="grid min-h-9 grid-cols-[8rem_minmax(0,1fr)_6rem] items-center gap-2 px-3 py-1">
            <span>{COMPETENCES[competence]}</span>
            {premiere && avant === apres ? (
              <span className="col-span-2 text-right text-encre-2">Pas encore évalué</span>
            ) : (
              <>
                <svg aria-hidden width="100%" height="16">
                  <line x1={x(0)} x2={x(1)} y1="8" y2="8" strokeWidth="2" className="stroke-bleu-pale" />
                  <line x1={x(SEUIL)} x2={x(SEUIL)} y1="2" y2="14" strokeWidth="2" className="stroke-encre" />
                  {!premiere && (
                    <>
                      <line x1={x(avant)} x2={x(apres)} y1="8" y2="8" strokeWidth="2" className={baisse(avant, apres) ? "stroke-rouge" : "stroke-bleu"} />
                      <circle cx={x(avant)} cy="8" r="4" strokeWidth="2" className="fill-white stroke-bord" />
                    </>
                  )}
                  <circle cx={x(apres)} cy="8" r="5" strokeWidth="2" className={`stroke-white ${baisse(avant, apres) ? "fill-rouge" : "fill-bleu"}`} />
                </svg>
                <span className="text-right whitespace-nowrap">
                  {!premiere && (
                    <>
                      <span className="sr-only">Avant : </span>
                      <span className="text-encre-2">{pourcent(avant)}</span>
                      <ArrowRight size={12} aria-hidden className="mx-1 inline text-encre-2" />
                    </>
                  )}
                  <span className="sr-only">Après : </span>
                  <span className="font-semibold">{pourcent(apres)}</span>
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
      <p className="border-t border-filet px-3 py-2 text-petit text-encre-2">
        Estimation, pas une note.{premiere && " Première évaluation : rien à comparer pour l’instant."}
      </p>
    </Panneau>
  );
}

function Sources({ sources }: { sources: Bilan["reference"]["sources"] }) {
  return (
    <Panneau titre="Sources" icone={BookOpen} corps="" className="max-xl:order-last">
      {sources.length ? (
        <ul className="grid gap-x-6 gap-y-2 p-3 sm:grid-cols-2">
          {sources.map((s) => (
            <li key={s.lien}>
              <a href={s.lien} target="_blank" rel="noopener noreferrer" className="font-semibold text-bleu underline underline-offset-2 hover:text-bleu-fonce">
                {s.titre}
                <ExternalLink size={12} aria-hidden className="ml-1 inline" />
                <span className="sr-only"> (nouvel onglet)</span>
              </a>
              <p className="text-petit text-encre-2">
                {s.organisme}, {s.annee}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="p-3 text-encre-2 italic">Non disponible</p>
      )}
    </Panneau>
  );
}

export function ContenuBilan({ bilan, premiere }: { bilan: Bilan; premiere: boolean }) {
  const gravite = bilan.erreurs.filter((e) => e.type === "signe_gravite_ignore");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {gravite.map((e) => (
        <Alerte key={e.detail} ton="rouge" icone={ShieldAlert}>
          <strong>{ERREURS_TYPIQUES[e.type]}.</strong> {e.detail}
        </Alerte>
      ))}
      <Verdict bilan={bilan} />
      <BalanceIndices bilan={bilan} />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 gap-3 max-xl:contents xl:grid">
          <Commentaires bilan={bilan} />
          <Raisonnement bilan={bilan} />
          <Sources sources={bilan.reference.sources} />
        </div>
        <div className="min-w-0 gap-3 max-xl:contents xl:grid">
          <Erreurs erreurs={bilan.erreurs.filter((e) => e.type !== "signe_gravite_ignore")} />
          <Score bilan={bilan} />
          <Maitrises maitrises={bilan.maitrises} premiere={premiere} />
        </div>
      </div>
    </div>
  );
}

export function VueBilan({ id }: { id: string }) {
  const { data: bilan, error, refetch } = useBilan(id);
  const { data: progression } = useProgression();
  const { lancer, enCours } = useLancerCas();
  if (!bilan) {
    const ouverte = error instanceof ErreurRequete && error.statut === 409;
    return (
      <>
        <EnTete titre="Bilan du cas" />
        {!error ? (
          <Chargement />
        ) : ouverte ? (
          <Alerte action={<BoutonLien variante="principal" href={`/apprenant/seance/${id}`}>Reprendre la séance</BoutonLien>}>
            {messageErreur(error)}
          </Alerte>
        ) : (
          <EtatErreur message={messageErreur(error)} reessayer={() => void refetch()} />
        )}
      </>
    );
  }
  return (
    <>
      <EnTete
        titre={`Bilan du cas ${bilan.cas_code}`}
        detail={
          <span className="flex flex-wrap items-center gap-2">
            {bilan.motif}
            {bilan.fictif && <Etiquette>Cas fictif</Etiquette>}
          </span>
        }
        actions={
          <Bouton variante="principal" icone={Play} enCours={enCours} onClick={lancer}>
            Cas suivant
          </Bouton>
        }
      />
      <ContenuBilan bilan={bilan} premiere={progression?.historique.at(-1)?.seance_id === id} />
    </>
  );
}
