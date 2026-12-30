import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { Connexion, SessionOuverte, Utilisateur } from "@/contrats";
import { journaliser } from "./audit";
import { ErreurMetier } from "./erreurs";
import { dateIso, type Compte, type Etat } from "./etat";

export const DUREE_JETON_MS = 30 * 60 * 1000;
const SEL_FACTICE = randomBytes(16).toString("hex");

function deriver(motDePasse: string, sel: string): Promise<Buffer> {
  return new Promise((resoudre, rejeter) => {
    scrypt(motDePasse, sel, 32, (erreur, resultat) => (erreur ? rejeter(erreur) : resoudre(resultat)));
  });
}

export async function creerCompte(utilisateur: Utilisateur, motDePasse: string): Promise<Compte> {
  const sel = randomBytes(16).toString("hex");
  return { utilisateur, sel, empreinte: (await deriver(motDePasse, sel)).toString("hex") };
}

const hacherJeton = (jeton: string) => createHash("sha256").update(jeton).digest("hex");
const nonConnecte = () => new ErreurMetier(401, "non_connecte", "Votre session a expiré. Reconnectez-vous.");

export const trouverCompte = (etat: Etat, identifiant: string): Compte | undefined =>
  etat.comptes.find((c) => c.utilisateur.identifiant.toLowerCase() === identifiant.trim().toLowerCase());

export async function ouvrirSession(etat: Etat, saisie: Connexion): Promise<SessionOuverte> {
  const compte = trouverCompte(etat, saisie.identifiant);
  // Même calcul que le compte existe ou non, pour ne pas le révéler par la durée.
  const calculee = await deriver(saisie.mot_de_passe, compte?.sel ?? SEL_FACTICE);
  const attendue = compte ? Buffer.from(compte.empreinte, "hex") : randomBytes(32);
  const correct = timingSafeEqual(calculee, attendue);
  const accepte = correct && compte?.utilisateur.actif === true;

  // Un identifiant inconnu n'est pas recopié : ce peut être un mot de passe saisi au mauvais endroit.
  const trace = {
    acteur: compte?.utilisateur.identifiant ?? "inconnu",
    role: compte?.utilisateur.role ?? ("apprenant" as const),
    action: "connexion" as const,
    cible: "session",
  };
  if (!accepte || !compte) {
    journaliser(etat, { ...trace, resultat: "refus" });
    throw new ErreurMetier(401, "identifiants_invalides", "Identifiant ou mot de passe incorrect.");
  }
  for (const [k, v] of etat.jetons) if (v.expire <= etat.horloge()) etat.jetons.delete(k);
  const jeton = randomBytes(32).toString("base64url");
  const expire = etat.horloge() + DUREE_JETON_MS;
  etat.jetons.set(hacherJeton(jeton), { utilisateur_id: compte.utilisateur.id, expire });
  compte.utilisateur.derniere_connexion = dateIso(etat);
  journaliser(etat, { ...trace, resultat: "succes" });
  return { jeton, expire_le: dateIso(etat, expire), utilisateur: { ...compte.utilisateur } };
}

export function fermerSession(etat: Etat, jeton: string | null): void {
  if (jeton) etat.jetons.delete(hacherJeton(jeton));
}

export function identifier(etat: Etat, jeton: string | null): Utilisateur {
  if (!jeton) throw nonConnecte();
  const k = hacherJeton(jeton);
  const session = etat.jetons.get(k);
  const compte = etat.comptes.find((c) => c.utilisateur.id === session?.utilisateur_id);
  if (!session || !compte?.utilisateur.actif || session.expire <= etat.horloge()) {
    etat.jetons.delete(k);
    throw nonConnecte();
  }
  return compte.utilisateur;
}

export function revoquer(etat: Etat, utilisateurId: string): void {
  for (const [k, v] of etat.jetons) if (v.utilisateur_id === utilisateurId) etat.jetons.delete(k);
}

