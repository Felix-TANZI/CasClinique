"use client";

import { GitFork, Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import { BoutonIcone, Panneau } from "@/composants/ui";
import { ChampSuggestions } from "./champ-suggestions";
import { cleTexte } from "./libelles";

type Proprietes = {
  hypotheses: string[];
  diagnostics: string[];
  enAttente: string[];
  ajouter: (nom: string) => Promise<boolean>;
  retirer: (nom: string) => void;
};

export function Hypotheses({ hypotheses, diagnostics, enAttente, ajouter, retirer }: Proprietes) {
  const [saisie, setSaisie] = useState("");
  const liste = useRef<HTMLDivElement>(null);
  const presentes = new Set(hypotheses.map(cleTexte));
  const enCours = enAttente.some((cle) => cle.startsWith("ajouter_hypothese:"));

  const valider = async (texte: string) => {
    const nom = texte.trim();
    if (nom.length < 2 || enCours) return;
    setSaisie("");
    if (!(await ajouter(nom))) setSaisie((suite) => suite || nom);
  };

  return (
    <Panneau titre={`Hypothèses (${hypotheses.length})`} icone={GitFork} className="w-full shrink-0" corps="">
      <div ref={liste} tabIndex={-1} className="relative max-h-28 overflow-y-auto outline-none">
        {hypotheses.length === 0 ? (
          <p className="px-3 pt-2 text-encre-2">Aucune hypothèse.</p>
        ) : (
          <ul aria-label="Hypothèses" className="pt-1">
            {hypotheses.map((nom) => (
              <li key={nom} className="flex items-center gap-1 pr-1.5 pl-3">
                <span className="min-w-0 flex-1 py-0.5">{nom}</span>
                <button
                  type="button"
                  aria-label={`Retirer ${nom}`}
                  title="Retirer"
                  aria-busy={enAttente.includes(`retirer_hypothese:${nom}`)}
                  onClick={() => {
                    liste.current?.focus({ preventScroll: true });
                    retirer(nom);
                  }}
                  className="flex size-6 shrink-0 items-center justify-center rounded-commande text-encre-2 -outline-offset-2 hover:bg-rouge-pale hover:text-rouge pointer-coarse:size-10"
                >
                  <X size={14} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex items-center gap-1 p-2">
        <ChampSuggestions
          libelle="Nouvelle hypothèse"
          libelleMasque
          placeholder="Nouvelle hypothèse"
          classe="flex-1"
          valeur={saisie}
          changer={setSaisie}
          choisir={valider}
          options={diagnostics.filter((d) => !presentes.has(cleTexte(d)))}
        />
        <BoutonIcone libelle="Ajouter" cote="haut" icone={Plus} variante="secondaire" enCours={enCours} disabled={saisie.trim().length < 2} onClick={() => valider(saisie)} />
      </div>
    </Panneau>
  );
}
