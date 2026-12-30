"use client";

import { ChevronRight, History } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Bouton, Difficulte, Panneau } from "@/composants/ui";
import type { Progression } from "@/contrats";
import { dateCourte } from "@/lib/libelles";

const VISIBLES = 6;

export function Historique({ seances, className }: { seances: Progression["historique"]; className?: string }) {
  const [tout, setTout] = useState(false);
  const affichees = tout ? seances : seances.slice(0, VISIBLES);
  return (
    <Panneau
      titre="Cas terminés"
      icone={History}
      corps=""
      className={className}
      actions={
        seances.length > VISIBLES && (
          <Bouton variante="discret" aria-expanded={tout} onClick={() => setTout(!tout)}>
            {tout ? "Réduire" : `Afficher les ${seances.length}`}
          </Bouton>
        )
      }
    >
      <ul className="divide-y divide-filet">
        {affichees.map((s) => (
          <li key={s.seance_id}>
            <Link
              href={`/apprenant/seance/${s.seance_id}/bilan`}
              className="grid min-h-11 grid-cols-[3.5rem_minmax(0,1fr)_auto_4.5rem_auto] items-center gap-2 px-3 py-1.5 -outline-offset-2 hover:bg-fond"
            >
              <span className="text-petit text-encre-2">{dateCourte(s.terminee_le)}</span>
              <span className="min-w-0">
                <span className="block">{s.pathologie}</span>
                <span className="block truncate text-petit text-encre-2">
                  {s.cas_code}, {s.specialite}
                </span>
              </span>
              <Difficulte niveau={s.difficulte} />
              <span className="text-right">
                <span className="sr-only">Score : </span>
                {Math.round(s.score)}
                <span className="text-petit text-encre-2"> / 100</span>
              </span>
              <ChevronRight size={16} aria-hidden className="text-encre-2" />
            </Link>
          </li>
        ))}
      </ul>
    </Panneau>
  );
}
