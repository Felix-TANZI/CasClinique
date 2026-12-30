import { NextRequest } from "next/server";
import { beforeEach, expect, test, vi } from "vitest";
import { POST, GET } from "@/app/api/[...chemin]/route";
import { essaiPermis, lireCorps, oublierEssais, routeConnue } from "./filtre";
import { appelerApi } from "./relais";
import { fermerSession } from "./session";

vi.mock("./session", () => ({ lireJeton: async () => "jeton", ouvrirSession: vi.fn(), fermerSession: vi.fn() }));

const envoyer = (methode: "GET" | "POST", chemin: string, corps?: string) =>
  (methode === "GET" ? GET : POST)(
    new NextRequest(`http://hote.test/api${chemin}`, {
      method: methode,
      body: corps,
      headers: { host: "hote.test", origin: "http://hote.test", "x-requested-with": "fetch" },
    }),
    { params: Promise.resolve({ chemin: chemin.slice(1).split("/") }) },
  );

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  vi.stubEnv("API_MODE", "distante");
  vi.stubEnv("API_URL", "http://api.test");
});

test("seules les routes du contrat sont relayées", () => {
  expect(routeConnue("GET", "/sessions/abc-1/report")).toBe(true);
  expect(routeConnue("PATCH", "/cases/INF-001")).toBe(true);
  for (const [m, c] of [["GET", "/docs"], ["POST", "/auth/refresh"], ["GET", "/auth/logout"], ["GET", "/me/x"], ["DELETE", "/users/1"], ["GET", "/cases/.."]])
    expect(routeConnue(m!, c!), `${m} ${c}`).toBe(false);
});

test("un lien ne peut pas fermer la session", async () => {
  expect((await envoyer("GET", "/auth/logout")).status).toBe(404);
  expect(fermerSession).not.toHaveBeenCalled();
});

test("la lecture s'arrête au plafond sans tout charger", async () => {
  let envoyes = 0;
  const flux = new ReadableStream({ pull: (c) => (envoyes++, c.enqueue(new Uint8Array(1000))) });
  const requete = new Request("http://hote.test", { method: "POST", body: flux, duplex: "half" } as RequestInit);
  expect(await lireCorps(requete, 5000)).toBeNull();
  expect(envoyes).toBeLessThan(10);
  expect(await lireCorps(new Request("http://hote.test", { method: "POST", body: "été" }), 5)).toBe("été");
});

test("un corps trop gros est refusé avant l'appel", async () => {
  const appel = vi.fn();
  vi.stubGlobal("fetch", appel);
  expect((await envoyer("POST", "/sessions", "x".repeat(600_000))).status).toBe(413);
  expect(appel).not.toHaveBeenCalled();
});

test("dix essais par identifiant, puis attente ou réussite", () => {
  for (let i = 0; i < 10; i++) expect(essaiPermis("Alice", 0)).toBe(true);
  expect(essaiPermis(" alice ", 0)).toBe(false);
  expect(essaiPermis("bob", 0)).toBe(true);
  expect(essaiPermis("alice", 5 * 60_000)).toBe(true);
  oublierEssais("alice");
  oublierEssais("bob");
});

test("la connexion répond 429 après dix échecs", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ code: "identifiants_invalides", message: "Non" }, { status: 401 }));
  const corps = JSON.stringify({ identifiant: "carole", mot_de_passe: "mauvais" });
  for (let i = 0; i < 10; i++) expect((await envoyer("POST", "/auth/login", corps)).status).toBe(401);
  expect((await envoyer("POST", "/auth/login", corps)).status).toBe(429);
});

test("une page HTML du service n'est jamais relayée", async () => {
  vi.stubGlobal("fetch", async () => new Response("<script>", { headers: { "content-type": "text/html" } }));
  expect((await appelerApi({ methode: "GET", chemin: "/me", jeton: null })).statut).toBe(502);
  vi.stubGlobal("fetch", async () => new Response("a;b", { headers: { "content-type": "text/csv; charset=utf-8" } }));
  expect(await appelerApi({ methode: "GET", chemin: "/exports", jeton: null })).toMatchObject({ statut: 200, corps: "a;b" });
});
