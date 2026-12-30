export const cx = (...valeurs: (string | false | null | undefined)[]) => valeurs.filter(Boolean).join(" ");
