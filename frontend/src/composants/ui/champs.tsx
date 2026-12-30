"use client";

import { ChevronDown, CircleAlert } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cx } from "@/lib/classes";

const bordure = "w-full rounded-commande border border-bord bg-white px-2.5 text-encre placeholder:text-encre-2 disabled:bg-fond aria-invalid:border-rouge";

type Habillage = { libelle: string; libelleMasque?: boolean; aide?: string; erreur?: string; classe?: string };

function Enveloppe({ id, libelle, libelleMasque, aide, erreur, classe, children }: Habillage & { id: string; children: ReactNode }) {
  return (
    <div className={cx("flex min-w-0 flex-col gap-1", classe)}>
      <label htmlFor={id} className={libelleMasque ? "sr-only" : "text-petit font-semibold"}>
        {libelle}
      </label>
      {children}
      {aide && !erreur && (
        <p id={`${id}-aide`} className="text-petit text-encre-2">
          {aide}
        </p>
      )}
      {erreur && (
        <p id={`${id}-erreur`} className="flex items-center gap-1 text-petit text-rouge">
          <CircleAlert size={12} aria-hidden className="shrink-0" />
          {erreur}
        </p>
      )}
    </div>
  );
}

const liens = (id: string, aide?: string, erreur?: string) => ({
  id,
  "aria-invalid": erreur ? true : undefined,
  "aria-describedby": erreur ? `${id}-erreur` : aide ? `${id}-aide` : undefined,
});

export function Champ({ libelle, libelleMasque, aide, erreur, classe, className, ...reste }: Habillage & ComponentProps<"input">) {
  const id = useId();
  return (
    <Enveloppe {...{ id, libelle, libelleMasque, aide, erreur, classe }}>
      <input {...liens(id, aide, erreur)} className={cx(bordure, "commande", className)} {...reste} />
    </Enveloppe>
  );
}

export function ZoneTexte({ libelle, libelleMasque, aide, erreur, classe, className, rows = 3, ...reste }: Habillage & ComponentProps<"textarea">) {
  const id = useId();
  return (
    <Enveloppe {...{ id, libelle, libelleMasque, aide, erreur, classe }}>
      <textarea {...liens(id, aide, erreur)} rows={rows} className={cx(bordure, "resize-y py-1.5", className)} {...reste} />
    </Enveloppe>
  );
}

export function Selecteur({ libelle, libelleMasque, aide, erreur, classe, className, children, ...reste }: Habillage & ComponentProps<"select">) {
  const id = useId();
  return (
    <Enveloppe {...{ id, libelle, libelleMasque, aide, erreur, classe }}>
      <span className="relative">
        <select {...liens(id, aide, erreur)} className={cx(bordure, "commande appearance-none pr-8", className)} {...reste}>
          {children}
        </select>
        <ChevronDown size={16} aria-hidden className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-encre-2" />
      </span>
    </Enveloppe>
  );
}

export function Case({ libelle, className, ...reste }: { libelle: ReactNode } & Omit<ComponentProps<"input">, "type">) {
  return (
    <label className={cx("flex items-start gap-2 py-1 pointer-coarse:py-2.5", className)}>
      <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-bleu" {...reste} />
      <span>{libelle}</span>
    </label>
  );
}
