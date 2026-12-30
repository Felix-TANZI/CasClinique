import { randomUUID } from "node:crypto";
import type { EvenementAudit, PageAudit } from "@/contrats";
import { dateIso, type Etat } from "./etat";

type Evenement = Omit<EvenementAudit, "id" | "date">;

/** `cible` : code de cas, identifiant de compte ou format, jamais une donnée de patient. */
export function journaliser(etat: Etat, evenement: Evenement): void {
  etat.audit.push({ id: randomUUID(), date: dateIso(etat), ...evenement });
}

export function lireAudit(
  etat: Etat,
  filtre: { action?: EvenementAudit["action"] | undefined; page: number; taille: number },
): PageAudit {
  const retenus = etat.audit.filter((e) => !filtre.action || e.action === filtre.action).reverse();
  const debut = (filtre.page - 1) * filtre.taille;
  return { elements: retenus.slice(debut, debut + filtre.taille), total: retenus.length, page: filtre.page };
}
