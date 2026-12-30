import { redirect } from "next/navigation";
import { ACCUEIL } from "@/lib/roles";
import { lireUtilisateur } from "@/serveur/session";

export default async function Accueil() {
  const utilisateur = await lireUtilisateur();
  redirect(utilisateur ? ACCUEIL[utilisateur.role] : "/connexion");
}
