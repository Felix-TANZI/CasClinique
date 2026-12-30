"use client";

import { FolderOpen } from "lucide-react";
import { useEffect, useRef } from "react";
import { NonDisponible, Panneau } from "@/composants/ui";
import { Rubrique, type Decouverte } from "@/contrats";
import { cx } from "@/lib/classes";
import { RUBRIQUES } from "@/lib/libelles";

export const idRubrique = (rubrique: Rubrique) => `dossier-${rubrique}`;

function grouper(liste: Decouverte[]) {
  const groupes = new Map<string, Decouverte[]>();
  for (const d of liste) groupes.set(d.libelle, [...(groupes.get(d.libelle) ?? []), d]);
  return [...groupes];
}

export function Dossier({ motif, decouvertes, nouvelles }: { motif: string; decouvertes: Decouverte[]; nouvelles: string[] }) {
  const zone = useRef<HTMLDivElement>(null);
  const premiere = nouvelles[0];
  useEffect(() => {
    if (premiere) zone.current?.querySelector(`[data-decouverte="${CSS.escape(premiere)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [premiere]);

  return (
    <Panneau titre="Dossier" icone={FolderOpen} className="h-full w-full" corps="overflow-hidden">
      <div ref={zone} tabIndex={0} role="region" aria-label="Informations du dossier" className="relative h-full overflow-y-auto -outline-offset-2">
        {Rubrique.options.map((rubrique) => {
          const elements = decouvertes.filter((d) => d.rubrique === rubrique && !(rubrique === "motif" && d.valeur === motif));
          const recentes = elements.filter((d) => nouvelles.includes(d.id)).length;
          const remplie = elements.length > 0 || rubrique === "motif";
          return (
            <section
              key={rubrique}
              id={idRubrique(rubrique)}
              aria-labelledby={`${idRubrique(rubrique)}-titre`}
              tabIndex={-1}
              className="border-filet px-3 py-1.5 outline-none focus:bg-bleu-pale not-first:border-t"
            >
              <h3 id={`${idRubrique(rubrique)}-titre`} className={cx("flex items-center gap-2 text-petit", remplie ? "font-semibold text-bleu-fonce" : "text-encre-2")}>
                <span className="flex-1">{RUBRIQUES[rubrique]}</span>
                {recentes > 0 && <span className="rounded-full bg-bleu px-1.5 text-white">+{recentes}</span>}
                {!remplie && <span className="sr-only">, vide</span>}
              </h3>
              {rubrique === "motif" && <p>{motif}</p>}
              {elements.length > 0 && (
                <dl>
                  {grouper(elements).map(([libelle, valeurs]) => (
                    <div key={libelle} className="grid grid-cols-[2fr_3fr] gap-x-2 py-0.5">
                      <dt className="text-encre-2">{libelle}</dt>
                      {valeurs.map((d) => (
                        <dd
                          key={d.id}
                          data-decouverte={d.id}
                          className={cx("col-start-2 rounded-sm break-words transition-colors duration-700", nouvelles.includes(d.id) && "bg-bleu-pale")}
                        >
                          {d.disponible ? d.valeur : <NonDisponible />}
                        </dd>
                      ))}
                    </div>
                  ))}
                </dl>
              )}
            </section>
          );
        })}
      </div>
    </Panneau>
  );
}
