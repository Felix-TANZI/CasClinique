import type { z } from "zod";
import { ErreurApi } from "@/contrats";

export class ErreurRequete extends Error {
  constructor(
    readonly statut: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

type Options = { methode?: "GET" | "POST" | "PATCH"; corps?: unknown; signal?: AbortSignal };

export async function appeler<T>(schema: z.ZodType<T>, chemin: string, options: Options = {}): Promise<T> {
  const { methode = "GET", corps, signal } = options;
  let reponse: Response;
  try {
    reponse = await fetch(`/api${chemin}`, {
      method: methode,
      headers: {
        "X-Requested-With": "fetch",
        ...(corps !== undefined && { "Content-Type": "application/json" }),
      },
      body: corps === undefined ? undefined : JSON.stringify(corps),
      signal,
    });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw new ErreurRequete(0, "hors_ligne", "Connexion impossible. Vérifiez votre réseau puis réessayez.");
  }
  const contenu: unknown = reponse.status === 204 ? undefined : await reponse.json().catch(() => null);
  if (!reponse.ok) {
    const lu = ErreurApi.safeParse(contenu);
    throw lu.success
      ? new ErreurRequete(reponse.status, lu.data.code, lu.data.message)
      : new ErreurRequete(reponse.status, "inconnue", "Le service a rencontré une erreur. Réessayez.");
  }
  return schema.parse(contenu);
}

export const messageErreur = (erreur: unknown) =>
  erreur instanceof ErreurRequete ? erreur.message : "Une erreur inattendue est survenue. Réessayez.";
