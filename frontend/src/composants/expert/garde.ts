"use client";

import { useEffect } from "react";

const QUESTION = "Vos modifications ne sont pas enregistrées. Quitter quand même ?";

// Avertit avant de perdre une saisie : fermeture, lien interne, déconnexion ou bouton « Précédent ».
export function useGardeSaisie(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const fermeture = (e: BeforeUnloadEvent) => e.preventDefault();
    const clic = (e: MouseEvent) => {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const cible = e.target instanceof Element ? e.target.closest("a[href], button[aria-label='Se déconnecter']") : null;
      if (!cible || cible.getAttribute("href")?.startsWith("#") || cible.getAttribute("target") === "_blank") return;
      if (!window.confirm(QUESTION)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    // « popstate » arrive trop tard : le routeur a déjà changé d'écran. Sans l'API Navigation, ce cas n'est pas couvert.
    const precedent = (e: NavigateEvent) => {
      if (e.navigationType === "traverse" && e.cancelable && !window.confirm(QUESTION)) e.preventDefault();
    };
    const navigation = "navigation" in window ? window.navigation : undefined;
    window.addEventListener("beforeunload", fermeture);
    window.addEventListener("click", clic, true);
    navigation?.addEventListener("navigate", precedent);
    return () => {
      window.removeEventListener("beforeunload", fermeture);
      window.removeEventListener("click", clic, true);
      navigation?.removeEventListener("navigate", precedent);
    };
  }, [active]);
}
