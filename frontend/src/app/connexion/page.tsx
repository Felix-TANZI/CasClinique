import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ACCUEIL } from "@/lib/roles";
import { lireUtilisateur } from "@/serveur/session";
import { FormulaireConnexion } from "./formulaire";

export const metadata: Metadata = { title: "Connexion" };

export default async function PageConnexion({ searchParams }: { searchParams: Promise<{ expiree?: string }> }) {
  const utilisateur = await lireUtilisateur();
  if (utilisateur) redirect(ACCUEIL[utilisateur.role]);
  return <FormulaireConnexion expiree={(await searchParams).expiree !== undefined} />;
}
