import { ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Marque } from "@/composants/cadre/marque";
import { FormulaireConnexion } from "@/composants/connexion/formulaire";
import { ACCUEIL } from "@/lib/roles";
import { lireUtilisateur } from "@/serveur/session";

export const metadata: Metadata = { title: "Connexion" };

export default async function PageConnexion({ searchParams }: { searchParams: Promise<{ expiree?: string | string[] }> }) {
  const utilisateur = await lireUtilisateur();
  if (utilisateur) redirect(ACCUEIL[utilisateur.role]);
  const { expiree } = await searchParams;
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center p-4">
      <div className="w-full max-w-88 rounded-panneau border border-filet bg-white p-5">
        <h1 className="flex items-center gap-2 text-titre font-bold">
          <Marque />
          CasClinique
        </h1>
        <p className="mt-1 mb-4 text-encre-2">Exercez votre raisonnement diagnostique.</p>
        <FormulaireConnexion expiree={expiree === "1"} />
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-petit text-encre-2">
        <ShieldAlert size={14} aria-hidden className="shrink-0 text-rouge" />
        Outil pédagogique, pas clinique
      </p>
    </main>
  );
}
