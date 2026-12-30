import { NextResponse, type NextRequest } from "next/server";
import { SessionOuverte } from "@/contrats";
import { appelerApi, type Methode } from "@/serveur/relais";
import { fermerSession, lireJeton, ouvrirSession } from "@/serveur/session";

const TAILLE_MAX = 512 * 1024;
type Contexte = { params: Promise<{ chemin: string[] }> };

const refuser = (statut: number, code: string, message: string) =>
  NextResponse.json({ code, message }, { status: statut, headers: { "Cache-Control": "no-store" } });

// Protection contre les requêtes intersites, en plus du cookie SameSite=Strict.
function origineValide(requete: NextRequest) {
  const origine = requete.headers.get("origin");
  const hote = requete.headers.get("x-forwarded-host") ?? requete.headers.get("host");
  return !!origine && URL.canParse(origine) && new URL(origine).host === hote;
}

async function relayer(requete: NextRequest, { params }: Contexte) {
  const methode = requete.method as Methode;
  const segments = (await params).chemin;
  if (segments.some((s) => !/^[\w-]{1,80}$/.test(s))) return refuser(404, "introuvable", "Adresse inconnue.");
  const chemin = "/" + segments.join("/");

  let corps: unknown;
  if (methode !== "GET") {
    if (!origineValide(requete) || requete.headers.get("x-requested-with") !== "fetch") return refuser(403, "origine_refusee", "Requête refusée.");
    const brut = await requete.text();
    if (brut.length > TAILLE_MAX) return refuser(413, "trop_volumineux", "Contenu trop volumineux.");
    try {
      corps = brut ? JSON.parse(brut) : undefined;
    } catch {
      return refuser(400, "json_invalide", "Contenu illisible.");
    }
  }

  const jeton = await lireJeton();
  const reponse = await appelerApi({ methode, chemin, parametres: requete.nextUrl.searchParams, corps, jeton });

  if (chemin === "/auth/login" && reponse.statut < 300) {
    const session = SessionOuverte.parse(reponse.corps);
    await ouvrirSession(session.jeton, session.expire_le);
    return NextResponse.json(session.utilisateur, { headers: { "Cache-Control": "no-store" } });
  }
  if (chemin === "/auth/logout" || (reponse.statut === 401 && jeton)) await fermerSession();

  const entetes = { ...reponse.entetes, "Cache-Control": "no-store" };
  if (reponse.statut === 204) return new NextResponse(null, { status: 204, headers: entetes });
  if (typeof reponse.corps === "string") return new NextResponse(reponse.corps, { status: reponse.statut, headers: entetes });
  return NextResponse.json(reponse.corps, { status: reponse.statut, headers: entetes });
}

export { relayer as GET, relayer as POST, relayer as PATCH };
