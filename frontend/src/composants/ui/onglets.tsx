"use client";

import type { LucideIcon } from "lucide-react";
import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "@/lib/classes";

export type Onglet<C extends string> = { cle: C; libelle: string; icone?: LucideIcon; compteur?: number; contenu: ReactNode };

export function Onglets<C extends string>({ libelle, onglets, actif, changer, className }: { libelle: string; onglets: Onglet<C>[]; actif: C; changer: (cle: C) => void; className?: string }) {
  const base = useId();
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
    <div className={cx("flex min-h-0 flex-col", className)}>
      <div ref={liste} role="tablist" aria-label={libelle} onKeyDown={clavier} className="flex shrink-0 overflow-x-auto border-b border-filet">
        {onglets.map(({ cle, libelle: nom, icone: Icone, compteur }) => (
          <button
            key={cle}
            type="button"
            role="tab"
            id={`${base}-${cle}`}
            aria-selected={cle === actif}
            aria-controls={`${base}-panneau`}
            tabIndex={cle === actif ? 0 : -1}
            onClick={() => changer(cle)}
            className={cx(
              "commande inline-flex flex-1 items-center justify-center gap-1.5 border-b-2 px-3 font-semibold whitespace-nowrap -outline-offset-2 sm:flex-none",
              cle === actif ? "border-bleu text-bleu" : "border-transparent text-encre-2 hover:text-encre",
            )}
          >
            {Icone && <Icone size={16} aria-hidden />}
            {nom}
            {compteur !== undefined && <span className="text-petit">{compteur}</span>}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${base}-panneau`} aria-labelledby={`${base}-${actif}`} className="min-h-0 flex-1">
        {onglets.find((o) => o.cle === actif)?.contenu}
      </div>
    </div>
  );
}
