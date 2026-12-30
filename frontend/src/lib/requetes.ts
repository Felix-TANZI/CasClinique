"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import * as c from "@/contrats";
import { appeler } from "./api";

const parametres = (valeurs: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams();
  for (const [cle, v] of Object.entries(valeurs)) if (v !== undefined && v !== "") p.set(cle, String(v));
  return p.size ? `?${p}` : "";
};

// Après écriture, invalide les listes concernées.
function useEcriture<R, E = void>(envoyer: (entree: E) => Promise<R>, cles: string[]) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: envoyer,
    onSuccess: () => Promise.all(cles.map((cle) => client.invalidateQueries({ queryKey: [cle] }))),
  });
}

// Comptes
export const useConnexion = () =>
  useMutation({ mutationFn: (corps: c.Connexion) => appeler(c.Utilisateur, "/auth/login", { methode: "POST", corps }) });
export const useDeconnexion = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => appeler(z.undefined(), "/auth/logout", { methode: "POST" }),
    onSuccess: () => client.clear(),
  });
};
export const useSpecialites = () =>
  useQuery({ queryKey: ["specialites"], queryFn: ({ signal }) => appeler(z.array(c.Specialite), "/specialties", { signal }) });
export const useCreerSpecialite = () =>
  useEcriture((corps: c.SaisieSpecialite) => appeler(c.Specialite, "/specialties", { methode: "POST", corps }), ["specialites", "audit"]);
export const useModifierSpecialite = () =>
  useEcriture(
    ({ id, ...corps }: { id: string; active?: boolean } & Partial<c.SaisieSpecialite>) =>
      appeler(c.Specialite, `/specialties/${id}`, { methode: "PATCH", corps }),
    ["specialites", "audit"],
  );
export const useUtilisateurs = () =>
  useQuery({ queryKey: ["utilisateurs"], queryFn: ({ signal }) => appeler(z.array(c.Utilisateur), "/users", { signal }) });
export const useCreerUtilisateur = () =>
  useEcriture((corps: c.SaisieUtilisateur) => appeler(c.Utilisateur, "/users", { methode: "POST", corps }), ["utilisateurs", "audit"]);
export const useModifierUtilisateur = () =>
  useEcriture(
    ({ id, ...corps }: { id: string } & c.ModificationUtilisateur) =>
      appeler(c.Utilisateur, `/users/${id}`, { methode: "PATCH", corps }),
    ["utilisateurs", "audit"],
  );

// Cas
export const useListeCas = (filtre: Partial<c.FiltreCas>) =>
  useQuery({
    queryKey: ["cas", filtre],
    queryFn: ({ signal }) => appeler(c.PageCas, `/cases${parametres(filtre)}`, { signal }),
    placeholderData: keepPreviousData,
  });
export const useCas = (id: string) =>
  useQuery({ queryKey: ["cas", id], queryFn: ({ signal }) => appeler(c.CasDetail, `/cases/${id}`, { signal }) });
export const useCorrigerCas = (id: string) =>
  useEcriture((corps: c.CorrectionCas) => appeler(c.CasDetail, `/cases/${id}`, { methode: "PATCH", corps }), ["cas"]);
export const useDeciderCas = (id: string) =>
  useEcriture((corps: c.DecisionCas) => appeler(c.CasDetail, `/cases/${id}/validation`, { methode: "POST", corps }), ["cas"]);
export const useSignalerIncoherence = (id: string) =>
  useEcriture(
    (corps: c.SaisieIncoherence) => appeler(c.Incoherence, `/cases/${id}/issues`, { methode: "POST", corps }),
    ["incoherences"],
  );
export const useIncoherences = () =>
  useQuery({
    queryKey: ["incoherences"],
    queryFn: ({ signal }) => appeler(z.array(c.Incoherence), "/issues", { signal }),
    refetchInterval: 10_000,
  });
export const adresseExport = (format: "json" | "csv", filtre: Partial<c.FiltreCas> = {}) =>
  `/api/exports${parametres({ ...filtre, format })}`;

// Séances
export const useProgression = () =>
  useQuery({ queryKey: ["progression"], queryFn: ({ signal }) => appeler(c.Progression, "/me/progress", { signal }) });
export const useDiagnostics = () =>
  useQuery({
    queryKey: ["diagnostics"],
    queryFn: ({ signal }) => appeler(z.array(z.string()), "/diagnostics", { signal }),
    staleTime: Infinity,
  });
export const useDemarrerSeance = () =>
  useEcriture(() => appeler(c.Seance, "/sessions", { methode: "POST" }), ["progression"]);
export const useSeance = (id: string) =>
  useQuery({ queryKey: ["seance", id], queryFn: ({ signal }) => appeler(c.Seance, `/sessions/${id}`, { signal }) });

function useEtapeSeance<E>(id: string, suffixe: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (corps: E) => appeler(c.Seance, `/sessions/${id}/${suffixe}`, { methode: "POST", corps }),
    onSuccess: (seance) => client.setQueryData(["seance", id], seance),
  });
}
export const useAgir = (id: string) => useEtapeSeance<c.ActionSeance>(id, "actions");
export const useQuestionner = (id: string) => useEtapeSeance<c.SaisieMessage>(id, "messages");
export const useDemanderAide = (id: string) => useEtapeSeance<void>(id, "hints");
export const useSoumettre = (id: string) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (corps: c.SaisieDiagnostic) => appeler(c.Bilan, `/sessions/${id}/diagnosis`, { methode: "POST", corps }),
    onSuccess: (bilan) => {
      client.setQueryData(["bilan", id], bilan);
      client.removeQueries({ queryKey: ["seance", id] });
      return client.invalidateQueries({ queryKey: ["progression"] });
    },
  });
};
export const useBilan = (id: string) =>
  useQuery({
    queryKey: ["bilan", id],
    queryFn: ({ signal }) => appeler(c.Bilan, `/sessions/${id}/report`, { signal }),
    staleTime: Infinity,
  });

// Administration
export const useExtractions = () =>
  useQuery({
    queryKey: ["extractions"],
    queryFn: ({ signal }) => appeler(z.array(c.Extraction), "/extractions", { signal }),
    refetchInterval: (q) => (q.state.data?.some((e) => e.statut === "en_cours") ? 1500 : false),
  });
export const useLancerExtraction = () =>
  useEcriture(() => appeler(c.Extraction, "/extractions", { methode: "POST" }), ["extractions", "cas", "audit"]);
export const useAudit = (filtre: { action?: string; page: number; taille?: number }) =>
  useQuery({
    queryKey: ["audit", filtre],
    queryFn: ({ signal }) => appeler(c.PageAudit, `/audit${parametres(filtre)}`, { signal }),
    placeholderData: keepPreviousData,
  });
