"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Depart = { type: "lien"; adresse: string } | { type: "retour" };

// Retient la fermeture, les liens et le bouton Précédent tant que la saisie n'est pas enregistrée.
export function useGarde(actif: boolean) {
  const routeur = useRouter();
  const [depart, setDepart] = useState<Depart | null>(null);
  const libre = useRef(false);
  const jalon = useRef(false);

  useEffect(() => {
    if (!actif) return;
    if (!jalon.current) {
      // Une entrée d'historique identique absorbe le premier retour.
      window.history.pushState(window.history.state, "", window.location.href);
      jalon.current = true;
    }
    const fermeture = (e: BeforeUnloadEvent) => {
      if (!libre.current) e.preventDefault();
    };
    const clic = (e: MouseEvent) => {
      const lien = e.target instanceof Element ? e.target.closest("a") : null;
      if (libre.current || !lien || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || lien.target === "_blank") return;
      const adresse = new URL(lien.href, window.location.href);
      if (adresse.pathname === window.location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      setDepart({ type: "lien", adresse: adresse.pathname + adresse.search });
    };
    const retour = () => {
      if (libre.current) return;
      window.history.pushState(window.history.state, "", window.location.href);
      setDepart({ type: "retour" });
    };
    window.addEventListener("beforeunload", fermeture);
    document.addEventListener("click", clic, true);
    window.addEventListener("popstate", retour);
    return () => {
      window.removeEventListener("beforeunload", fermeture);
      document.removeEventListener("click", clic, true);
      window.removeEventListener("popstate", retour);
    };
  }, [actif]);

  const quitter = () => {
    if (!depart) return;
    libre.current = true;
    if (depart.type === "lien") routeur.push(depart.adresse);
    else window.history.go(-2);
  };
  return { demande: depart !== null, rester: () => setDepart(null), quitter };
}
