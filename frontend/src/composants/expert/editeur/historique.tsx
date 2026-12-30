import { History } from "lucide-react";
import { Panneau } from "@/composants/ui";
import type { VersionCas } from "@/contrats";
import { dateHeure } from "@/lib/libelles";

const ACTIONS: Record<VersionCas["action"], string> = { creation: "Création", correction: "Correction", validation: "Validation", rejet: "Rejet" };

export function Historique({ versions }: { versions: VersionCas[] }) {
  return (
    <Panneau titre="Historique" icone={History} corps="max-h-80 overflow-y-auto">
      <ol tabIndex={0} aria-label="Versions du cas" className="divide-y divide-filet">
        {versions.toReversed().map((v, i) => (
          <li key={i} className="px-3 py-1.5">
            <p className="flex items-baseline justify-between gap-2">
              <span className="font-semibold">{ACTIONS[v.action]} <span className="font-normal text-encre-2">v{v.version}</span></span>
              <time dateTime={v.date} className="text-petit text-encre-2">{dateHeure(v.date)}</time>
            </p>
            <p className="text-petit text-encre-2">{v.auteur}</p>
            {v.commentaire && <p className="text-petit break-words">{v.commentaire}</p>}
          </li>
        ))}
      </ol>
    </Panneau>
  );
}
