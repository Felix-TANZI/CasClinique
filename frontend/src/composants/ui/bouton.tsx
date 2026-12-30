import { LoaderCircle, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "@/lib/classes";

const VARIANTES = {
  principal: "bg-bleu text-white hover:bg-bleu-fonce",
  secondaire: "border border-bord bg-white text-encre hover:bg-bleu-pale",
  discret: "text-bleu hover:bg-bleu-pale",
  danger: "border border-rouge bg-white text-rouge hover:bg-rouge-pale",
};
type Variante = keyof typeof VARIANTES;

const style = (variante: Variante, classe?: string) =>
  cx(
    "commande inline-flex shrink-0 items-center justify-center gap-1.5 rounded-commande px-3 font-semibold whitespace-nowrap",
    "transition-colors disabled:cursor-not-allowed disabled:opacity-50",
    VARIANTES[variante],
    classe,
  );

type Commun = { variante?: Variante; icone?: LucideIcon };

export function Bouton({
  variante = "secondaire",
  icone: Icone,
  enCours,
  children,
  className,
  disabled,
  type = "button",
  ...reste
}: Commun & { enCours?: boolean } & ComponentProps<"button">) {
  return (
    <button type={type} className={style(variante, className)} disabled={disabled || enCours} aria-busy={enCours} {...reste}>
      {enCours ? <LoaderCircle size={16} className="animate-spin" aria-hidden /> : Icone && <Icone size={16} aria-hidden />}
      {children}
    </button>
  );
}

export function BoutonLien({ variante = "secondaire", icone: Icone, children, className, ...reste }: Commun & ComponentProps<typeof Link>) {
  return (
    <Link className={style(variante, className)} {...reste}>
      {Icone && <Icone size={16} aria-hidden />}
      {children}
    </Link>
  );
}

const COTES = {
  bas: "top-full left-1/2 mt-1 -translate-x-1/2",
  basGauche: "top-full right-0 mt-1",
  droite: "left-full top-1/2 ml-1.5 -translate-y-1/2",
  haut: "bottom-full left-1/2 mb-1 -translate-x-1/2",
};

export function Infobulle({ texte, cote = "bas", children }: { texte: string; cote?: keyof typeof COTES; children: ReactNode }) {
  return (
    <span className="group/bulle relative inline-flex">
      {children}
      <span
        aria-hidden
        className={cx(
          "pointer-events-none invisible absolute z-40 rounded-commande bg-encre px-2 py-1 text-petit font-normal whitespace-nowrap text-white",
          "group-focus-within/bulle:visible group-hover/bulle:visible pointer-coarse:hidden",
          COTES[cote],
        )}
      >
        {texte}
      </span>
    </span>
  );
}

// Bouton à icône seule : le libellé sert de nom accessible et d'infobulle.
export function BoutonIcone({
  libelle,
  icone: Icone,
  cote,
  variante = "discret",
  enCours,
  className,
  disabled,
  ...reste
}: { libelle: string; icone: LucideIcon; cote?: keyof typeof COTES; variante?: Variante; enCours?: boolean } & Omit<
  ComponentProps<"button">,
  "children"
>) {
  return (
    <Infobulle texte={libelle} cote={cote}>
      <button
        type="button"
        aria-label={libelle}
        aria-busy={enCours}
        disabled={disabled || enCours}
        className={style(variante, cx("aspect-square !px-0", className))}
        {...reste}
      >
        {enCours ? <LoaderCircle size={16} className="animate-spin" aria-hidden /> : <Icone size={16} aria-hidden />}
      </button>
    </Infobulle>
  );
}
