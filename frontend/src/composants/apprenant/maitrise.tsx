import { CircleCheck, CircleDashed, CircleDot, Minus, type LucideIcon } from "lucide-react";
import { Jauge } from "@/composants/ui";
import type { Palier } from "@/contrats";
import { cx } from "@/lib/classes";
import { PALIERS } from "@/lib/libelles";

export const SEUIL = 0.95;
const OBSERVATIONS_FIABLES = 3;
const ICONES: Record<Palier, LucideIcon> = { non_evalue: Minus, a_travailler: CircleDashed, en_cours: CircleDot, acquis: CircleCheck };

type Mesure = { maitrise: number; palier: Palier; observations: number };

export function NomPalier({ palier }: { palier: Palier }) {
  const Icone = ICONES[palier];
  return (
    <span className={cx("inline-flex items-center gap-1 whitespace-nowrap", palier === "non_evalue" ? "text-encre-2" : "font-semibold")}>
      <Icone size={14} aria-hidden className={palier === "non_evalue" ? "" : "text-bleu"} />
      {PALIERS[palier]}
    </span>
  );
}

const fiabilite = (n: number) => n < OBSERVATIONS_FIABLES ? `${n} obs., provisoire` : `${n} observations`;

// Sans observation, aucune jauge : une barre vide se lirait comme 0 %.
export function MesureMaitrise({ libelle, mesure }: { libelle: string; mesure: Mesure }) {
  if (mesure.palier === "non_evalue") return <NomPalier palier="non_evalue" />;
  return (
    <div className="grid gap-1">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <NomPalier palier={mesure.palier} />
        <span className="text-petit text-encre-2">{fiabilite(mesure.observations)}</span>
      </div>
      <Jauge valeur={mesure.maitrise} libelle={libelle} seuil={SEUIL} />
    </div>
  );
}

export const RepereSeuil = () => (
  <span className="inline-flex items-center gap-1.5 text-petit whitespace-nowrap text-encre-2">
    <span aria-hidden className="h-3 w-0.5 bg-encre" />
    Repère à 95 %
  </span>
);
