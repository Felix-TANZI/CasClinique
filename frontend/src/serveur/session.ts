import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { Utilisateur, type Role } from "@/contrats";
import { ACCUEIL } from "@/lib/roles";
import { appelerApi } from "./relais";

const securise = () => process.env.COOKIE_SECURISE !== "false";
const nomCookie = () => (securise() ? "__Host-session" : "session");

// Le cookie ne contient jamais le jeton en clair : chiffrement authentifié AES-256-GCM.
function cle() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET doit compter 32 caractères au minimum.");
  return createHash("sha256").update(secret).digest();
}
export function chiffrer(jeton: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", cle(), iv);
  const contenu = Buffer.concat([c.update(jeton, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), contenu]).toString("base64url");
}
export function dechiffrer(valeur: string) {
  const octets = Buffer.from(valeur, "base64url");
  const secret = cle();
  try {
    const d = createDecipheriv("aes-256-gcm", secret, octets.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(octets.subarray(12, 28));
    return Buffer.concat([d.update(octets.subarray(28)), d.final()]).toString("utf8");
  } catch {
    return null; // Cookie altéré ou ancien secret : session refusée.
  }
}

export async function lireJeton() {
  const valeur = (await cookies()).get(nomCookie())?.value;
  return valeur ? dechiffrer(valeur) : null;
}

export async function ouvrirSession(jeton: string, expireLe: string) {
  (await cookies()).set(nomCookie(), chiffrer(jeton), {
    httpOnly: true,
    secure: securise(),
    sameSite: "strict",
    path: "/",
    expires: new Date(expireLe),
  });
}

export async function fermerSession() {
  (await cookies()).set(nomCookie(), "", { httpOnly: true, secure: securise(), sameSite: "strict", path: "/", maxAge: 0 });
}

export const lireUtilisateur = cache(async () => {
  const jeton = await lireJeton();
  if (!jeton) return null;
  const reponse = await appelerApi({ methode: "GET", chemin: "/me", jeton });
  if (reponse.statut === 401) return null;
  if (reponse.statut !== 200) throw new Error("Session illisible.");
  return Utilisateur.parse(reponse.corps);
});

// À appeler dans chaque page protégée : le contrôle se fait au plus près des données.
export async function exigerRole(role: Role) {
  const utilisateur = await lireUtilisateur();
  if (!utilisateur) redirect("/connexion");
  if (utilisateur.role !== role) redirect(ACCUEIL[utilisateur.role]);
  return utilisateur;
}
