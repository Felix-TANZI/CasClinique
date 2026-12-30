import { randomUUID } from "node:crypto";
import type { ModificationUtilisateur, SaisieSpecialite, SaisieUtilisateur, Specialite, Utilisateur } from "@/contrats";
import { journaliser } from "./audit";
import { creerCompte, revoquer, trouverCompte } from "./authentification";
import { conflit, introuvable, refusMetier } from "./erreurs";
import type { Etat } from "./etat";
import { normaliser, uniques } from "./texte";

type ModificationSpecialite = Partial<SaisieSpecialite> & { active?: boolean | undefined };

function specialitePourRole(etat: Etat, role: Utilisateur["role"], specialiteId: string | null): string | null {
  if (role !== "expert") return null;
  if (!specialiteId) throw refusMetier("specialite_requise", "Un expert doit avoir une spécialité.");
  if (!etat.specialites.some((s) => s.id === specialiteId)) throw refusMetier("specialite_inconnue", "Cette spécialité n'existe pas.");
  return specialiteId;
}

const tracer = (etat: Etat, admin: Utilisateur, action: "compte" | "specialite", cible: string) =>
  journaliser(etat, { acteur: admin.identifiant, role: admin.role, action, cible, resultat: "succes" });

export async function ajouterUtilisateur(etat: Etat, admin: Utilisateur, saisie: SaisieUtilisateur): Promise<Utilisateur> {
  const compte = await creerCompte(
    {
      id: randomUUID(),
      identifiant: saisie.identifiant,
      nom_affiche: saisie.nom_affiche,
      role: saisie.role,
      specialite_id: specialitePourRole(etat, saisie.role, saisie.specialite_id),
      actif: true,
      derniere_connexion: null,
    },
    saisie.mot_de_passe,
  );
  // Vérifié après le calcul asynchrone, sinon deux créations simultanées passeraient.
  if (trouverCompte(etat, saisie.identifiant)) throw conflit("identifiant_pris", "Cet identifiant est déjà utilisé.");
  etat.comptes.push(compte);
  tracer(etat, admin, "compte", compte.utilisateur.identifiant);
  return compte.utilisateur;
}

export function modifierUtilisateur(etat: Etat, admin: Utilisateur, id: string, saisie: ModificationUtilisateur): Utilisateur {
  const utilisateur = etat.comptes.find((c) => c.utilisateur.id === id)?.utilisateur;
  if (!utilisateur) throw introuvable("Compte");
  const role = saisie.role ?? utilisateur.role;
  const actif = saisie.actif ?? utilisateur.actif;
  if (id === admin.id && (!actif || role !== "administrateur")) {
    throw conflit("propre_compte", "Vous ne pouvez ni désactiver ni rétrograder votre propre compte.");
  }
  const specialite_id = specialitePourRole(etat, role, saisie.specialite_id === undefined ? utilisateur.specialite_id : saisie.specialite_id);
  Object.assign(utilisateur, { role, actif, specialite_id, nom_affiche: saisie.nom_affiche ?? utilisateur.nom_affiche });
  if (!actif) revoquer(etat, id);
  tracer(etat, admin, "compte", utilisateur.identifiant);
  return utilisateur;
}

export const compterCas = (etat: Etat, s: Etat["specialites"][number]): Specialite => ({
  ...s,
  nombre_cas: etat.cas.filter((c) => c.specialite_id === s.id).length,
});

/** Les pathologies d'une spécialité restreindraient la réponse : l'apprenant ne les reçoit pas. */
export function listerSpecialites(etat: Etat, utilisateur: Utilisateur): Specialite[] {
  const toutes = etat.specialites.map((s) => compterCas(etat, s));
  return utilisateur.role === "apprenant" ? toutes.map((s) => ({ ...s, pathologies: [] })) : toutes;
}

function exigerNomLibre(etat: Etat, nom: string, sauf?: string): void {
  if (etat.specialites.some((s) => s.id !== sauf && normaliser(s.nom) === normaliser(nom))) {
    throw conflit("specialite_existante", "Une spécialité porte déjà ce nom.");
  }
}

export function ajouterSpecialite(etat: Etat, admin: Utilisateur, saisie: SaisieSpecialite): Specialite {
  exigerNomLibre(etat, saisie.nom);
  const base = normaliser(saisie.nom).replace(/ /g, "-") || "specialite";
  const id = etat.specialites.some((s) => s.id === base) ? `${base}-${randomUUID().slice(0, 8)}` : base;
  const specialite = { id, nom: saisie.nom, pathologies: uniques(saisie.pathologies), active: true };
  etat.specialites.push(specialite);
  tracer(etat, admin, "specialite", id);
  return compterCas(etat, specialite);
}

export function modifierSpecialite(etat: Etat, admin: Utilisateur, id: string, saisie: ModificationSpecialite): Specialite {
  const specialite = etat.specialites.find((s) => s.id === id);
  if (!specialite) throw introuvable("Spécialité");
  if (saisie.nom !== undefined) exigerNomLibre(etat, saisie.nom, id);
  specialite.nom = saisie.nom ?? specialite.nom;
  specialite.pathologies = saisie.pathologies ? uniques(saisie.pathologies) : specialite.pathologies;
  specialite.active = saisie.active ?? specialite.active;
  tracer(etat, admin, "specialite", id);
  return compterCas(etat, specialite);
}
