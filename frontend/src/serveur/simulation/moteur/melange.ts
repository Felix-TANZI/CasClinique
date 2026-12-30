import { createHash } from "node:crypto";

const empreinte = (graine: string, valeur: string) =>
  createHash("sha256").update(`${graine}|${valeur}`).digest("hex");

/** Identifiant sans signification, propre à une séance. */
export const identifiantNeutre = (graine: string, prefixe: string, valeur: string): string =>
  `${prefixe}-${empreinte(graine, valeur).slice(0, 12)}`;

/**
 * Ordre stable pour une même graine. Si le hasard regroupe toutes les bonnes
 * réponses en tête, la première est échangée avec la dernière.
 */
export function melanger<T>(
  graine: string,
  elements: readonly T[],
  texteDe: (e: T) => string,
  estBonne: (e: T) => boolean,
): T[] {
  const ordre = [...elements].sort((a, b) =>
    empreinte(graine, texteDe(a)) < empreinte(graine, texteDe(b)) ? -1 : 1,
  );
  const bonnes = ordre.filter(estBonne).length;
  if (bonnes > 0 && bonnes < ordre.length && ordre.slice(0, bonnes).every(estBonne)) {
    const premier = ordre[0] as T;
    ordre[0] = ordre[ordre.length - 1] as T;
    ordre[ordre.length - 1] = premier;
  }
  return ordre;
}
