import type { CasDetail } from "@/contrats";

// Cas complet, réservé au serveur : ne jamais le renvoyer tel quel à un apprenant.
export type CasSimule = CasDetail & {
  conduites_leurres: string[];
  synonymes_diagnostic: string[];
};

export type RequeteSimulee = {
  methode: "GET" | "POST" | "PATCH";
  chemin: string; // Sans le préfixe /api, par exemple « /sessions/abc/hints ».
  parametres: URLSearchParams;
  corps: unknown;
  jeton: string | null;
};

export type ReponseSimulee = {
  statut: number;
  corps: unknown; // Chaîne brute pour un export CSV.
  entetes?: Record<string, string>;
};
