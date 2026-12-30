import { randomUUID } from "node:crypto";
import type {
  CasDetail,
  CasResume,
  CorrectionCas,
  DecisionCas,
  FiltreCas,
  Incoherence,
  PageCas,
  Provenance,
  SaisieIncoherence,
  Utilisateur,
} from "@/contrats";
import type { CasSimule } from "../types";
import { journaliser } from "./audit";
import { rubriquesManquantes } from "./dossier";
import { exigerRole, exigerSpecialite, peutVoirSpecialite } from "./droits";
import { conflit, introuvable, refusMetier } from "./erreurs";
import { dateIso, type Etat, type IncoherenceInterne } from "./etat";
import { normaliser } from "./texte";

export const DELAI_TRANSMISSION_MS = 5_000;
export const DELAI_TRAITEMENT_MS = 20_000;

export function filtrerCas(etat: Etat, utilisateur: Utilisateur, filtre: FiltreCas): CasSimule[] {
  exigerRole(utilisateur, "expert", "administrateur");
  const mots = normaliser(filtre.recherche ?? "").split(" ").filter(Boolean);
  const retenus = etat.cas.filter((c) => {
    const texte = normaliser(`${c.code} ${c.pathologie} ${c.motif}`);
    return (
      peutVoirSpecialite(utilisateur, c.specialite_id) &&
      (!filtre.specialite_id || c.specialite_id === filtre.specialite_id) &&
      (!filtre.pathologie || c.pathologie === filtre.pathologie) &&
      (!filtre.difficulte || c.difficulte === filtre.difficulte) &&
      (!filtre.statut || c.statut === filtre.statut) &&
      (!filtre.anonymise || c.champs_suspects_restants === 0) &&
      mots.every((mot) => texte.includes(mot))
    );
  });
  const sens = filtre.ordre === "asc" ? 1 : -1;
  const comparer = (a: CasSimule, b: CasSimule): number =>
    filtre.tri === "difficulte" ? a.difficulte - b.difficulte : a[filtre.tri].localeCompare(b[filtre.tri], "fr", { numeric: true });
  return retenus.sort((a, b) => sens * comparer(a, b) || a.code.localeCompare(b.code));
}

export function listerCas(etat: Etat, utilisateur: Utilisateur, filtre: FiltreCas): PageCas {
  const retenus = filtrerCas(etat, utilisateur, filtre);
  const debut = (filtre.page - 1) * filtre.taille;
  return { elements: retenus.slice(debut, debut + filtre.taille) satisfies CasResume[], total: retenus.length, page: filtre.page };
}

export function trouverCas(etat: Etat, utilisateur: Utilisateur, id: string): CasSimule {
  exigerRole(utilisateur, "expert", "administrateur");
  const cas = etat.cas.find((c) => c.id === id);
  if (!cas) throw introuvable("Cas");
  exigerSpecialite(utilisateur, cas);
  return cas;
}

function exigerVersion(cas: CasSimule, version: number): void {
  if (cas.version !== version) {
    throw conflit("version_perimee", "Ce cas a été modifié entre-temps. Rechargez-le avant d'enregistrer.");
  }
}

const trace = (utilisateur: Utilisateur, cas: CasSimule) => ({
  acteur: utilisateur.identifiant,
  role: utilisateur.role,
  cible: cas.code,
});

/** L'auteur d'un ajout est fixé ici : il ne peut pas être déclaré par le client. */
function signerProvenance(anciennes: readonly Provenance[], nouvelles: readonly Provenance[], auteur: string): Provenance[] {
  return nouvelles.map((n) => {
    const ancienne = anciennes.find((a) => a.champ === n.champ);
    const inchangee = ancienne?.statut === n.statut && ancienne.source === n.source && ancienne.auteur === n.auteur;
    if (inchangee) return ancienne;
    return { ...n, auteur: n.statut === "ajoute" ? auteur : null };
  });
}

export function corrigerCas(etat: Etat, utilisateur: Utilisateur, id: string, saisie: CorrectionCas): CasDetail {
  exigerRole(utilisateur, "expert");
  const cas = trouverCas(etat, utilisateur, id);
  exigerVersion(cas, saisie.version);
  const date = dateIso(etat);
  cas.version += 1;
  cas.pathologie = saisie.pathologie;
  cas.difficulte = saisie.difficulte;
  cas.contenu = saisie.contenu;
  cas.motif = saisie.contenu.motif;
  cas.provenance = signerProvenance(cas.provenance, saisie.provenance, utilisateur.nom_affiche);
  cas.champs_suspects = cas.champs_suspects.map((c) => ({ ...c, traite: c.traite || saisie.champs_suspects_traites.includes(c.id) }));
  cas.champs_suspects_restants = cas.champs_suspects.filter((c) => !c.traite).length;
  cas.rubriques_manquantes = rubriquesManquantes(cas.contenu);
  cas.statut = "a_verifier";
  cas.modifie_le = date;
  cas.historique.push({ version: cas.version, date, auteur: utilisateur.nom_affiche, action: "correction", commentaire: saisie.commentaire });
  journaliser(etat, { ...trace(utilisateur, cas), action: "correction", resultat: "succes" });
  return cas;
}

function motifDeRefus(cas: CasSimule): string | null {
  if (cas.champs_suspects.some((c) => !c.traite)) return "Traitez tous les champs suspects avant de valider ce cas.";
  const { diagnostic, explication, sources } = cas.contenu.solution;
  const manques = [
    !diagnostic.trim() && "le diagnostic",
    !explication.trim() && "l'explication",
    sources.length === 0 && "au moins une source",
  ].filter(Boolean);
  return manques.length > 0 ? `Pour valider ce cas, complétez : ${manques.join(", ")}.` : null;
}

export function deciderCas(etat: Etat, utilisateur: Utilisateur, id: string, saisie: DecisionCas): CasDetail {
  exigerRole(utilisateur, "expert");
  const cas = trouverCas(etat, utilisateur, id);
  exigerVersion(cas, saisie.version);
  const action = saisie.decision === "valide" ? "validation" : "rejet";
  const refus = saisie.decision === "valide" ? motifDeRefus(cas) : null;
  if (refus) {
    journaliser(etat, { ...trace(utilisateur, cas), action, resultat: "refus" });
    throw refusMetier("validation_impossible", refus);
  }
  const date = dateIso(etat);
  cas.statut = saisie.decision;
  cas.modifie_le = date;
  cas.historique.push({ version: cas.version, date, auteur: utilisateur.nom_affiche, action, commentaire: saisie.commentaire });
  journaliser(etat, { ...trace(utilisateur, cas), action, resultat: "succes" });
  return cas;
}

/** Le suivi est déduit du temps écoulé : la transmission est automatique. */
export function vueIncoherence(etat: Etat, i: IncoherenceInterne): Incoherence {
  const jalons = [
    { statut: "signalee" as const, instant: i.creee_le },
    { statut: "transmise" as const, instant: i.creee_le + DELAI_TRANSMISSION_MS },
    { statut: "traitee" as const, instant: i.creee_le + DELAI_TRAITEMENT_MS },
  ].filter((j) => j.instant <= etat.horloge());
  const statut = jalons.at(-1)?.statut ?? "signalee";
  return {
    id: i.id,
    cas_id: i.cas_id,
    cas_code: etat.cas.find((c) => c.id === i.cas_id)?.code ?? "",
    champ: i.champ,
    description: i.description,
    auteur: i.auteur,
    statut,
    etapes: jalons.map((j) => ({ statut: j.statut, date: dateIso(etat, j.instant) })),
    reponse: statut === "traitee" ? "Réponse simulée : dossier source relu, signalement pris en compte." : null,
  };
}

export function signaler(etat: Etat, utilisateur: Utilisateur, id: string, saisie: SaisieIncoherence): Incoherence {
  exigerRole(utilisateur, "expert");
  const cas = trouverCas(etat, utilisateur, id);
  const incoherence = { ...saisie, id: randomUUID(), cas_id: cas.id, auteur: utilisateur.nom_affiche, creee_le: etat.horloge() };
  etat.incoherences.push(incoherence);
  journaliser(etat, { ...trace(utilisateur, cas), action: "retour", resultat: "succes" });
  return vueIncoherence(etat, incoherence);
}

export function listerIncoherences(etat: Etat, utilisateur: Utilisateur): Incoherence[] {
  exigerRole(utilisateur, "expert", "administrateur");
  const visibles = new Set(etat.cas.filter((c) => peutVoirSpecialite(utilisateur, c.specialite_id)).map((c) => c.id));
  return etat.incoherences.filter((i) => visibles.has(i.cas_id)).map((i) => vueIncoherence(etat, i)).reverse();
}
