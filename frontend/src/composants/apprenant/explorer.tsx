"use client";

import { Check, FlaskConical, Lightbulb, ListTree, Plus, Stethoscope, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Alerte, Bouton, BoutonIcone, Champ, Panneau } from "@/composants/ui";
import type { ActionSeance, Aide, Seance } from "@/contrats";

const NIVEAUX: Record<Aide["type"], string> = {
  orientation: "Orientation",
  focalisation: "Focalisation",
  interpretation: "Interprétation",
  explication: "Explication",
};
const SUIVANTES = ["quelle rubrique explorer", "quel élément observer", "ce que cet élément suggère", "la réponse justifiée"];

type Commun = { seance: Seance; occupe: boolean };
type Agir = (action: ActionSeance, reussite?: () => void) => void;

function ListeExamens({ examens, type, agir, occupe }: { examens: Seance["examens"]; type: "examen" | "examen_physique"; agir: Agir; occupe: boolean }) {
  if (examens.length === 0) return <p className="text-encre-2">Aucun examen proposé pour ce cas.</p>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {examens.map((e) => (
        <li key={e.id} className="max-w-full">
          <button
            type="button"
            // aria-disabled garde le focus du clavier sur l'examen qui vient d'être demandé.
            aria-disabled={e.demande || occupe}
            onClick={() => !e.demande && !occupe && agir({ type, cible: e.id })}
            className="flex max-w-full items-center gap-1 rounded-commande border border-bord bg-white px-2 py-1 text-left hover:bg-bleu-pale aria-disabled:cursor-default aria-disabled:bg-fond aria-disabled:text-encre-2 pointer-coarse:min-h-11"
          >
            {e.demande ? <Check size={14} aria-hidden className="shrink-0 text-bleu" /> : <Plus size={14} aria-hidden className="shrink-0 text-bleu" />}
            <span className="min-w-0 break-words">{e.nom}</span>
            {e.demande && <span className="sr-only"> (déjà demandé, résultat dans le dossier)</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function Examens({ seance, agir, occupe }: Commun & { agir: Agir }) {
  return (
    <>
      <Panneau titre="Examen physique" icone={Stethoscope}>
        <ListeExamens examens={seance.examens_physiques} type="examen_physique" agir={agir} occupe={occupe} />
      </Panneau>
      <Panneau titre="Examens complémentaires" icone={FlaskConical}>
        <ListeExamens examens={seance.examens} type="examen" agir={agir} occupe={occupe} />
      </Panneau>
    </>
  );
}

export function Hypotheses({ seance, agir, occupe, listeDiagnostics }: Commun & { agir: Agir; listeDiagnostics: string }) {
  const [nom, setNom] = useState("");
  const ajouter = (e: FormEvent) => {
    e.preventDefault();
    const cible = nom.trim();
    if (cible.length >= 2 && !occupe) agir({ type: "ajouter_hypothese", cible }, () => setNom(""));
  };
  return (
    <Panneau titre="Mes hypothèses" icone={ListTree}>
      {seance.hypotheses.length === 0 ? (
        <p className="mb-2 text-encre-2">Notez ce à quoi vous pensez. Vous pourrez changer d’avis.</p>
      ) : (
        <ul className="mb-2 flex flex-col">
          {seance.hypotheses.map((h) => (
            <li key={h} className="flex items-center gap-2 border-b border-filet">
              <span className="min-w-0 flex-1 break-words">{h}</span>
              <BoutonIcone libelle={`Retirer ${h}`} icone={X} cote="basGauche" disabled={occupe} onClick={() => agir({ type: "retirer_hypothese", cible: h })} />
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={ajouter} className="flex items-end gap-2">
        <Champ libelle="Nouvelle hypothèse" classe="flex-1" list={listeDiagnostics} value={nom} onChange={(e) => setNom(e.target.value)} maxLength={120} autoComplete="off" />
        <Bouton type="submit" icone={Plus} disabled={occupe || nom.trim().length < 2}>
          Ajouter
        </Bouton>
      </form>
    </Panneau>
  );
}

export function Indices({ seance, demander, enCours, occupe }: Commun & { demander: () => void; enCours: boolean }) {
  const suivante = SUIVANTES[seance.aides.length];
  return (
    <Panneau titre="Indices" icone={Lightbulb} actions={seance.points_retires > 0 && <span className="text-petit font-semibold text-rouge">−{seance.points_retires} points</span>}>
      <div className="flex flex-col gap-2">
        {seance.aide_suggeree && <Alerte icone={Lightbulb}>Vous semblez hésiter : un indice peut vous aider. Il reste facultatif.</Alerte>}
        {seance.aides.length > 0 && (
          <ol aria-live="polite" className="flex flex-col gap-2">
            {seance.aides.map((a) => (
              <li key={a.niveau} className="rounded-commande border border-bleu-moyen bg-bleu-pale px-3 py-2">
                <p className="text-petit font-semibold text-bleu-fonce">
                  {a.niveau}. {NIVEAUX[a.type]}
                </p>
                <p>{a.texte}</p>
              </li>
            ))}
          </ol>
        )}
        {suivante ? (
          <>
            <p className="text-petit text-encre-2">
              Indice {seance.aides.length + 1} sur 4 : {suivante}.
            </p>
            <Bouton icone={Lightbulb} enCours={enCours} disabled={occupe} onClick={demander} className="self-start">
              Indice (−5 points)
            </Bouton>
          </>
        ) : (
          <p className="text-encre-2">Les quatre indices ont été donnés.</p>
        )}
      </div>
    </Panneau>
  );
}
