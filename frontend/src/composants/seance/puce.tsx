import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cx } from "@/lib/classes";

// Choix compact : 24 px à la souris, 36 px au toucher.
export function Puce({ icone: Icone, children, className, ...reste }: { icone?: LucideIcon } & ComponentProps<"button">) {
  const active = reste["aria-pressed"] === true;
  return (
    <button
      type="button"
      className={cx(
        "inline-flex h-6 max-w-full min-w-0 items-center gap-1 rounded-full border px-2 text-petit disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:h-9 pointer-coarse:px-3",
        active ? "border-bleu bg-bleu-pale font-semibold text-bleu-fonce" : "border-bord bg-white hover:bg-bleu-pale",
        className,
      )}
      {...reste}
    >
      {Icone && <Icone size={12} aria-hidden className="shrink-0 text-bleu" />}
      <span className="truncate">{children}</span>
    </button>
  );
}
