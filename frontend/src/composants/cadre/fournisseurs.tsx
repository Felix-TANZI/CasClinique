"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { FournisseurAvis } from "@/composants/ui";
import { ErreurRequete } from "@/lib/api";

export function Fournisseurs({ children }: { children: ReactNode }) {
  const routeur = useRouter();
  const [client] = useState(() => {
    // Session expirée : retour à la connexion, quel que soit l'appel en cause.
    const onError = (erreur: unknown) => {
      if (erreur instanceof ErreurRequete && erreur.statut === 401 && erreur.code !== "identifiants_invalides")
        routeur.replace("/connexion?expiree=1");
    };
    return new QueryClient({
        queryCache: new QueryCache({ onError }),
        mutationCache: new MutationCache({ onError }),
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            retry: (essais, erreur) => essais < 2 && erreur instanceof ErreurRequete && (erreur.statut === 0 || erreur.statut >= 500),
          },
        },
      });
  });
  return (
    <QueryClientProvider client={client}>
      <FournisseurAvis>{children}</FournisseurAvis>
    </QueryClientProvider>
  );
}
