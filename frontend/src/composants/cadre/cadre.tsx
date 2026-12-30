"use client";

import { ChartNoAxesColumn, DatabaseZap, Download, House, ListChecks, LogOut, MessageSquareWarning, ScrollText, ShieldAlert, Stethoscope, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { BoutonIcone, Infobulle, useAvis } from "@/composants/ui";
import type { Role, Utilisateur } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { cx } from "@/lib/classes";
import { ROLES } from "@/lib/libelles";
import { useDeconnexion } from "@/lib/requetes";
import { ACCUEIL } from "@/lib/roles";
import { Marque } from "./marque";

type Entree = { href: string; libelle: string; icone: LucideIcon; aussi?: string };
const NAVIGATION: Record<Role, Entree[]> = {
  apprenant: [
    { href: "/apprenant", libelle: "Tableau de bord", icone: House, aussi: "/apprenant/seance" },
    { href: "/apprenant/progression", libelle: "Progression", icone: ChartNoAxesColumn },
  ],
  expert: [
    { href: "/expert", libelle: "Cas à vérifier", icone: ListChecks, aussi: "/expert/cas" },
    { href: "/expert/incoherences", libelle: "Incohérences", icone: MessageSquareWarning },
    { href: "/expert/exports", libelle: "Exports", icone: Download },
  ],
  administrateur: [
    { href: "/admin/comptes", libelle: "Comptes", icone: Users },
    { href: "/admin/specialites", libelle: "Spécialités", icone: Stethoscope },
    { href: "/admin/extractions", libelle: "Extractions", icone: DatabaseZap },
    { href: "/admin/journal", libelle: "Journal", icone: ScrollText },
  ],
};

export function Cadre({ utilisateur, children }: { utilisateur: Utilisateur; children: ReactNode }) {
  const chemin = usePathname();
  const routeur = useRouter();
  const deconnexion = useDeconnexion();
  const annoncer = useAvis();
  const entrees = NAVIGATION[utilisateur.role];
  const quitter = () =>
    deconnexion.mutate(undefined, {
      onSuccess: () => routeur.replace("/connexion"),
      onError: (e) => annoncer(messageErreur(e), "erreur"),
    });

  return (
    <div className="flex h-dvh flex-col">
      <a href="#contenu" className="sr-only z-50 rounded-commande bg-bleu px-3 py-2 text-white focus:not-sr-only focus:absolute focus:top-1 focus:left-1">
        Aller au contenu
      </a>
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-filet bg-white px-3 md:pl-4">
        <Link href={ACCUEIL[utilisateur.role]} className="flex items-center gap-2 font-bold">
          <Marque />
          <span className="max-sm:sr-only">CasClinique</span>
        </Link>
        <p className="flex min-w-0 items-center gap-1.5 text-petit text-encre-2">
          <ShieldAlert size={14} aria-hidden className="shrink-0 text-rouge" />
          <span>
            Outil pédagogique, pas clinique<span className="max-lg:hidden"> : ne pas l’utiliser pour soigner un patient</span>
          </span>
        </p>
        <div className="ml-auto flex items-center gap-1">
          <p className="text-right text-petit leading-tight max-md:hidden">
            <span className="block font-semibold">{utilisateur.nom_affiche}</span>
            <span className="text-encre-2">{ROLES[utilisateur.role]}</span>
          </p>
          <BoutonIcone libelle="Se déconnecter" icone={LogOut} cote="basGauche" enCours={deconnexion.isPending} onClick={quitter} />
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col-reverse md:flex-row">
        <nav aria-label="Navigation principale" className="shrink-0 border-filet bg-white max-md:border-t md:w-14 md:border-r md:py-2">
          <ul className="flex justify-around md:flex-col md:items-center md:gap-1">
            {entrees.map(({ href, libelle, icone: Icone, aussi }) => {
              const actif = chemin === href || (!!aussi && chemin.startsWith(aussi));
              return (
                <li key={href} className="max-md:flex-1 max-md:[&>span]:w-full">
                  <Infobulle texte={libelle} cote="droite">
                    <Link
                      href={href}
                      aria-current={actif ? "page" : undefined}
                      className={cx(
                        "flex items-center justify-center rounded-commande max-md:h-12 max-md:w-full max-md:flex-col max-md:gap-0.5 md:size-10",
                        actif ? "bg-bleu-pale text-bleu" : "text-encre-2 hover:bg-fond hover:text-encre",
                      )}
                    >
                      <Icone size={20} aria-hidden />
                      <span className="text-petit leading-none md:sr-only">{libelle}</span>
                    </Link>
                  </Infobulle>
                </li>
              );
            })}
          </ul>
        </nav>
        <main id="contenu" tabIndex={-1} className="relative min-h-0 min-w-0 flex-1 overflow-y-auto p-3 outline-none md:p-4">
          {children}
        </main>
      </div>
    </div>
  );
}
