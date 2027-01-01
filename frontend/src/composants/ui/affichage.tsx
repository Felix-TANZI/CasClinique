import { CircleAlert, Inbox, LoaderCircle, RotateCcw, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "@/lib/classes";
import { Bouton } from "./bouton";

export function Panneau({
  titre,
  icone: Icone,
  actions,
  children,
  className,
  corps,
  niveau: Titre = "h2",
}: {
  titre?: ReactNode;
  icone?: LucideIcon;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  corps?: string;
  niveau?: "h2" | "h3";
}) {
  return (
    <section className={cx("flex min-w-0 flex-col rounded-panneau border border-filet bg-white", className)}>
      {(titre || actions) && (
        <header className="flex min-h-10 items-center gap-2 border-b border-filet px-3 py-1">
          {Icone && <Icone size={16} aria-hidden className="shrink-0 text-bleu" />}
          <Titre className="min-w-0 flex-1 truncate font-semibold">{titre}</Titre>
          {actions}
        </header>
      )}
      <div className={cx("min-h-0 flex-1", corps ?? "p-3")}>{children}</div>
    </section>
  );
}

// En-tête d'écran : titre de 18 px et actions sur une seule ligne.
export function EnTete({ titre, detail, actions }: { titre: ReactNode; detail?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
      <h1 className="text-titre font-bold">{titre}</h1>
      {detail && <div className="text-encre-2">{detail}</div>}
      {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const TONS = {
  neutre: "border-filet bg-fond text-encre-2",
  bleu: "border-bleu-moyen bg-bleu-pale text-bleu-fonce",
  plein: "border-bleu bg-bleu text-white",
  rouge: "border-rouge bg-rouge-pale text-rouge-fonce",
};

export function Etiquette({ ton = "neutre", icone: Icone, children }: { ton?: keyof typeof TONS; icone?: LucideIcon; children: ReactNode }) {
  return (
    <span className={cx("inline-flex h-5 shrink-0 items-center gap-1 rounded-full border px-2 text-petit font-semibold whitespace-nowrap", TONS[ton])}>
      {Icone && <Icone size={12} aria-hidden />}
      {children}
    </span>
  );
}

// Difficulté sur trois points, avec un équivalent en texte.
export function Difficulte({ niveau }: { niveau: 1 | 2 | 3 }) {
  return (
    <span role="img" aria-label={`Difficulté ${niveau} sur 3`} title={`Difficulté ${niveau} sur 3`} className="inline-flex items-center gap-0.5">
      {[1, 2, 3].map((n) => (
        <span key={n} className={cx("size-2 rounded-full border border-bleu", n <= niveau ? "bg-bleu" : "bg-white")} />
      ))}
    </span>
  );
}

// Barre dessinée en SVG : la largeur ne dépend d'aucun style en ligne.
export function Jauge({ valeur, libelle, ton = "bleu", seuil }: { valeur: number; libelle: string; ton?: "bleu" | "rouge"; seuil?: number }) {
  const largeur = Math.round(Math.min(1, Math.max(0, valeur)) * 100);
  return (
    <svg role="img" aria-label={`${libelle} : ${largeur} %`} viewBox="0 0 100 6" preserveAspectRatio="none" className="h-1.5 w-full overflow-hidden rounded-full">
      <rect width="100" height="6" className="fill-bleu-pale" />
      <rect width={largeur} height="6" className={ton === "bleu" ? "fill-bleu" : "fill-rouge"} />
      {seuil !== undefined && <rect x={seuil * 100 - 0.5} width="1" height="6" className="fill-encre" />}
    </svg>
  );
}

export function Alerte({ ton = "bleu", icone: Icone = CircleAlert, children, action }: { ton?: "bleu" | "rouge"; icone?: LucideIcon; children: ReactNode; action?: ReactNode }) {
  return (
    <div
      role={ton === "rouge" ? "alert" : "status"}
      className={cx("flex flex-wrap items-center gap-2 rounded-commande border px-3 py-2", ton === "rouge" ? TONS.rouge : TONS.bleu)}
    >
      <Icone size={16} aria-hidden className="shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  );
}

export function Chargement({ libelle = "Chargement" }: { libelle?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 p-6 text-encre-2">
      <LoaderCircle size={16} aria-hidden className="animate-spin" />
      {libelle}…
    </div>
  );
}

export function EtatErreur({ message, reessayer }: { message: string; reessayer?: () => void }) {
  return (
    <div className="p-3">
      <Alerte ton="rouge" action={reessayer && <Bouton icone={RotateCcw} onClick={reessayer}>Réessayer</Bouton>}>
        {message}
      </Alerte>
    </div>
  );
}

export function EtatVide({ titre, children, icone: Icone = Inbox }: { titre: string; children?: ReactNode; icone?: LucideIcon }) {
  return (
    <div className="flex flex-col items-center gap-1.5 px-4 py-8 text-center">
      <Icone size={20} aria-hidden className="text-bleu" />
      <p className="font-semibold">{titre}</p>
      {children && <div className="max-w-prose text-encre-2">{children}</div>}
    </div>
  );
}

export const NonDisponible = () => <span className="text-encre-2 italic">Non disponible</span>;

// Tableau commun : en-têtes fixes et défilement horizontal interne.
export function Tableau({ legende, colonnes, children }: { legende: string; colonnes: ReactNode[]; children: ReactNode }) {
  return (
    <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={legende}>
      <table className="w-full border-collapse text-left [&_td]:border-t [&_td]:border-filet [&_td]:px-3 [&_td]:py-1.5 [&_tbody_tr:hover]:bg-fond">
        <caption className="sr-only">{legende}</caption>
        <thead className="text-petit text-encre-2">
          <tr>
            {colonnes.map((colonne, i) => (
              <th key={i} scope="col" className="h-8 px-3 font-semibold whitespace-nowrap">
                {colonne}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
