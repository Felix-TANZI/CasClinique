import type { Role, Utilisateur } from "@/contrats";
import type { CasSimule } from "../types";
import { interdit } from "./erreurs";
import type { SeanceInterne } from "./etat";

export function exigerRole(utilisateur: Utilisateur, ...roles: Role[]): void {
  if (!roles.includes(utilisateur.role)) throw interdit("Votre rôle ne permet pas cette action.");
}

/** L'administrateur voit tout, l'expert sa spécialité, l'apprenant aucun cas brut. */
export function peutVoirSpecialite(utilisateur: Utilisateur, specialiteId: string): boolean {
  if (utilisateur.role === "administrateur") return true;
  return utilisateur.role === "expert" && utilisateur.specialite_id === specialiteId;
}

export function exigerSpecialite(utilisateur: Utilisateur, cas: CasSimule): void {
  if (!peutVoirSpecialite(utilisateur, cas.specialite_id)) {
    throw interdit("Ce cas relève d'une autre spécialité.");
  }
}

export function exigerProprietaire(utilisateur: Utilisateur, seance: SeanceInterne): void {
  if (seance.utilisateur_id !== utilisateur.id) throw interdit("Cette séance appartient à un autre apprenant.");
}
