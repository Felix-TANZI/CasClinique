import type { z } from "zod";

/** Premier message de chaque champ, d'après la première partie du chemin. */
export function erreursParChamp(erreur: z.ZodError): Record<string, string> {
  const messages: Record<string, string> = {};
  for (const { path, message } of erreur.issues) messages[String(path[0])] ??= message;
  return messages;
}

/** Place le curseur dans le premier champ refusé, dans l'ordre du formulaire. */
export function viserErreur(formulaire: HTMLFormElement, erreurs: Record<string, string>) {
  const champ = Array.from(formulaire.elements).find((e) => erreurs[e.getAttribute("name") ?? ""]);
  (champ as HTMLElement | undefined)?.focus();
}
