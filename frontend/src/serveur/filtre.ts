import "server-only";

const ID = "[\\w-]{1,80}";
const ROUTES: Record<string, RegExp> = Object.fromEntries(
  Object.entries({
    GET: ["me", "me/progress", "specialties", "users", "cases", `cases/${ID}`, "issues", "exports", "extractions", "audit", "diagnostics", `sessions/${ID}`, `sessions/${ID}/report`],
    POST: ["auth/login", "auth/logout", "specialties", "users", `cases/${ID}/(validation|issues)`, "extractions", "sessions", `sessions/${ID}/(actions|messages|hints|diagnosis)`],
    PATCH: [`specialties/${ID}`, `users/${ID}`, `cases/${ID}`],
  }).map(([methode, chemins]) => [methode, new RegExp(`^/(${chemins.join("|")})$`)]),
);

// Seules les routes du contrat sont relayées : le reste de FastAPI n'est pas exposé.
export const routeConnue = (methode: string, chemin: string) => ROUTES[methode]?.test(chemin) ?? false;

/** Lit le corps par morceaux et rend null dès que le plafond est dépassé. */
export async function lireCorps(requete: Request, tailleMax: number): Promise<string | null> {
  if (!requete.body) return "";
  const lecteur = requete.body.getReader();
  const morceaux: Uint8Array[] = [];
  let taille = 0;
  for (let lu = await lecteur.read(); !lu.done; lu = await lecteur.read()) {
    taille += lu.value.byteLength;
    if (taille > tailleMax) {
      await lecteur.cancel().catch(() => undefined);
      return null;
    }
    morceaux.push(lu.value);
  }
  return Buffer.concat(morceaux).toString("utf8");
}

const ESSAIS_MAX = 10;
const FENETRE_MS = 5 * 60 * 1000;
const COMPTEURS_MAX = 5_000;
const compteurs = new Map<string, { essais: number; fin: number }>();
const cleDe = (identifiant: string) => identifiant.trim().toLowerCase().slice(0, 100);

// Compté avant la vérification : des essais simultanés ne contournent pas la limite.
export function essaiPermis(identifiant: string, maintenant = Date.now()): boolean {
  const cle = cleDe(identifiant);
  let compteur = compteurs.get(cle);
  if (!compteur || compteur.fin <= maintenant) {
    if (compteurs.size >= COMPTEURS_MAX) for (const [k, v] of compteurs) if (v.fin <= maintenant) compteurs.delete(k);
    if (compteurs.size >= COMPTEURS_MAX) return false;
    compteur = { essais: 0, fin: maintenant + FENETRE_MS };
    compteurs.set(cle, compteur);
  }
  return ++compteur.essais <= ESSAIS_MAX;
}
export const oublierEssais = (identifiant: string) => void compteurs.delete(cleDe(identifiant));
