export const dynamic = "force-dynamic";

// Contrôle d'état du conteneur : confirme que le serveur répond, sans rien révéler.
export function GET() {
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
