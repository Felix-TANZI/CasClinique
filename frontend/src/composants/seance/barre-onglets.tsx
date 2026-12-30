"use client";

import { useRef, type KeyboardEvent } from "react";
import { cx } from "@/lib/classes";

export type CleOnglet = "dossier" | "dialogue" | "examens" | "conclure";
type Onglet = { cle: CleOnglet; libelle: string; compteur: string | number; unite: string; nouveau?: boolean };

// Les panneaux restent montés : seule leur visibilité change, une saisie en cours survit.
export function BarreOnglets({ onglets, actif, changer }: { onglets: Onglet[]; actif: CleOnglet; changer: (cle: CleOnglet) => void }) {
  const liste = useRef<HTMLDivElement>(null);
  const clavier = (e: KeyboardEvent) => {
    const rang = onglets.findIndex((o) => o.cle === actif);
    const cible = { ArrowRight: rang + 1, ArrowLeft: rang - 1, Home: 0, End: onglets.length - 1 }[e.key];
    if (cible === undefined) return;
    e.preventDefault();
    const i = (cible + onglets.length) % onglets.length;
    changer(onglets[i]!.cle);
    liste.current?.querySelectorAll<HTMLButtonElement>("[role=tab]")[i]?.focus();
  };
  return (
    <div ref={liste} role="tablist" aria-label="Parties de la séance" onKeyDown={clavier} className="flex shrink-0 rounded-panneau border border-filet bg-white lg:hidden">
      {onglets.map(({ cle, libelle, compteur, unite, nouveau }) => (
        <button
          key={cle}
          type="button"
          role="tab"
          id={`onglet-${cle}`}
          aria-selected={cle === actif}
          aria-controls={`panneau-${cle}`}
          tabIndex={cle === actif ? 0 : -1}
          onClick={() => changer(cle)}
          className={cx(
            "commande flex min-w-0 flex-auto items-center justify-center gap-1 border-b-2 px-1 font-semibold whitespace-nowrap -outline-offset-2",
            cle === actif ? "border-bleu text-bleu" : "border-transparent text-encre-2",
          )}
        >
          {libelle}
          <span className={cx("rounded-full px-1 text-petit", nouveau && "bg-bleu text-white")}>
            {compteur}
            <span className="sr-only"> {nouveau ? `${unite}, nouveau` : unite}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
