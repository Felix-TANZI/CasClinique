"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useAvis } from "@/composants/ui";
import { messageErreur } from "@/lib/api";
import { useDemarrerSeance } from "@/lib/requetes";

// Ouvre le cas choisi par le tuteur ; le bouton reste occupé jusqu'à l'affichage de la séance.
export function useLancerCas() {
  const routeur = useRouter();
  const annoncer = useAvis();
  const demarrer = useDemarrerSeance();
  const [navigation, naviguer] = useTransition();
  const lancer = () =>
    demarrer.mutate(undefined, {
      onSuccess: (seance) => naviguer(() => routeur.push(`/apprenant/seance/${seance.id}`)),
      onError: (e) => annoncer(messageErreur(e), "erreur"),
    });
  return { lancer, enCours: demarrer.isPending || navigation };
}
