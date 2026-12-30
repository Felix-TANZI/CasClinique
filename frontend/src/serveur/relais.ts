import "server-only";
import { Bilan, Seance } from "@/contrats";

export type Methode = "GET" | "POST" | "PATCH";
export type Reponse = { statut: number; corps: unknown; entetes?: Record<string, string> };
type Requete = {
  methode: Methode;
  chemin: string;
  parametres?: URLSearchParams;
  corps?: unknown;
  jeton: string | null;
};

const erreur = (statut: number, code: string, message: string): Reponse => ({
  statut,
  corps: { code, message },
});

// Retire tout champ hors contrat : une solution envoyée par erreur n'atteint pas le navigateur.
function filtrer({ methode, chemin }: Requete, reponse: Reponse): Reponse {
  if (reponse.statut >= 400 || !/^\/sessions(\/|$)/.test(chemin)) return reponse;
  const fin = (methode === "POST" && chemin.endsWith("/diagnosis")) || chemin.endsWith("/report");
  const lu = (fin ? Bilan : Seance).safeParse(reponse.corps);
  if (lu.success) return { ...reponse, corps: lu.data };
  console.error("Réponse de séance hors contrat", chemin.replace(/\/[^/]{8,}/g, "/…"));
  return erreur(502, "reponse_invalide", "Le service a renvoyé une réponse inattendue.");
}

async function appelerDistante(requete: Requete): Promise<Reponse> {
  const base = process.env.API_URL;
  if (!base) throw new Error("API_URL est obligatoire quand API_MODE=distante.");
  const url = new URL(base.replace(/\/$/, "") + requete.chemin);
  requete.parametres?.forEach((valeur, cle) => url.searchParams.append(cle, valeur));
  const entetes: Record<string, string> = { Accept: "application/json, text/csv" };
  if (requete.jeton) entetes.Authorization = `Bearer ${requete.jeton}`;
  if (requete.corps !== undefined) entetes["Content-Type"] = "application/json";
  const reponse = await fetch(url, {
    method: requete.methode,
    headers: entetes,
    body: requete.corps === undefined ? undefined : JSON.stringify(requete.corps),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  const type = reponse.headers.get("content-type") ?? "";
  const vide = reponse.status === 204;
  if (!vide && !/^(application\/json|text\/csv)\s*(;|$)/i.test(type)) {
    await reponse.body?.cancel();
    return erreur(502, "reponse_invalide", "Le service a renvoyé une réponse inattendue.");
  }
  const disposition = reponse.headers.get("content-disposition");
  return {
    statut: reponse.status,
    corps: vide ? null : type.includes("json") ? await reponse.json() : await reponse.text(),
    entetes: { ...(type && { "Content-Type": type }), ...(disposition && { "Content-Disposition": disposition }) },
  };
}

export async function appelerApi(requete: Requete): Promise<Reponse> {
  const mode = process.env.API_MODE ?? (process.env.NODE_ENV === "production" ? "" : "simulation");
  try {
    if (mode === "distante") return filtrer(requete, await appelerDistante(requete));
    if (mode !== "simulation") throw new Error("API_MODE doit valoir « simulation » ou « distante ».");
    const { traiterRequeteSimulee } = await import("./simulation");
    const parametres = requete.parametres ?? new URLSearchParams();
    return filtrer(requete, await traiterRequeteSimulee({ ...requete, parametres, corps: requete.corps ?? null }));
  } catch (cause) {
    console.error("Appel de l'API impossible :", cause instanceof Error ? cause.message : "cause inconnue");
    return erreur(503, "service_indisponible", "Le service ne répond pas. Réessayez dans un instant.");
  }
}
