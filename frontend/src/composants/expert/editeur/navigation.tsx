"use client";

import { CircleDashed, CircleX, TriangleAlert } from "lucide-react";
import { Selecteur } from "@/composants/ui";
import { cx } from "@/lib/classes";
import { sectionManquante } from "./brouillon";
import { PROVENANCES } from "./champ-cas";
import { useEditeur } from "./contexte";
import { DOSSIER, SECTIONS, SOLUTION, sectionDe, type Section } from "./structure";

const PARTIES = [
  { titre: "Dossier", sections: DOSSIER },
  { titre: "Solution", sections: SOLUTION },
];

function useSignalements() {
  const { brouillon, erreurs, suspects } = useEditeur();
  return (section: Section) => ({
    suspects: suspects.filter((s) => sectionDe(s.champ) === section).length,
    erreurs: Object.keys(erreurs).filter((c) => sectionDe(c.replace("#source", "")) === section).length,
    manquante: sectionManquante(brouillon, section),
  });
}

export function Navigation({ active, choisir }: { active: Section; choisir: (s: Section) => void }) {
  const signaler = useSignalements();
  const texte = (section: Section) => {
    const s = signaler(section);
    return [s.erreurs > 0 && "à corriger", s.suspects > 0 && "suspect", s.manquante && "incomplet"].filter(Boolean).join(", ");
  };
  return (
    <>
      <Selecteur classe="lg:hidden" libelle="Rubrique" value={active} onChange={(e) => choisir(e.target.value as Section)}>
        {PARTIES.map(({ titre, sections }) => (
          <optgroup key={titre} label={titre}>
            {sections.map((s) => (
              <option key={s} value={s}>{SECTIONS[s].libelle + (texte(s) ? ` (${texte(s)})` : "")}</option>
            ))}
          </optgroup>
        ))}
      </Selecteur>
      <nav aria-label="Rubriques du cas" className="flex flex-col gap-2 max-lg:hidden">
        {PARTIES.map(({ titre, sections }) => (
          <div key={titre}>
            <h2 className="px-2 pb-0.5 text-petit font-semibold text-encre-2">{titre}</h2>
            <ul>
              {sections.map((s) => {
                const etat = signaler(s);
                return (
                  <li key={s}>
                    <button
                      type="button"
                      aria-current={s === active ? "true" : undefined}
                      onClick={() => choisir(s)}
                      className={cx(
                        "flex h-7 w-full items-center gap-1.5 rounded-commande px-2 text-left",
                        s === active ? "bg-bleu-pale font-semibold text-bleu-fonce" : "hover:bg-white",
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate">{SECTIONS[s].libelle}</span>
                      {etat.erreurs > 0 && <CircleX size={14} aria-hidden className="shrink-0 text-rouge" />}
                      {etat.suspects > 0 && <TriangleAlert size={14} aria-hidden className="shrink-0 text-rouge" />}
                      {etat.manquante && <CircleDashed size={14} aria-hidden className="shrink-0 text-encre-2" />}
                      {texte(s) && <span className="sr-only">, {texte(s)}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        <ul aria-label="Légende" className="flex flex-col gap-1 border-t border-filet px-2 pt-2 text-petit text-encre-2">
          <li className="flex items-center gap-1.5"><TriangleAlert size={13} aria-hidden className="text-rouge" /> Champ suspect</li>
          {Object.values(PROVENANCES).map(({ libelle, icone: Icone, classe }) => (
            <li key={libelle} className="flex items-center gap-1.5"><Icone size={13} aria-hidden className={classe} /> {libelle}</li>
          ))}
        </ul>
      </nav>
    </>
  );
}
