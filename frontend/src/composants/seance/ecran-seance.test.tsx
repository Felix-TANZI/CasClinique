import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Seance } from "@/contrats";
import { EcranSeance } from "./ecran-seance";

const remplacer = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: remplacer }) }));

const BASE: Seance = {
  id: "s1",
  statut: "en_cours",
  cas: { code: "TST-001", fictif: true, specialite: "Infectiologie", difficulte: 2, motif: "Fièvre depuis 2 jours" },
  raison_du_choix: "Test",
  commencee_le: "2026-12-30T08:00:00.000Z",
  decouvertes: [],
  messages: [],
  examens_physiques: [{ id: "p1", nom: "Poumons", demande: false }],
  examens: [{ id: "e1", nom: "Goutte épaisse", demande: false }],
  conduites_proposees: [{ id: "c1", libelle: "Surveiller" }],
  hypotheses: [],
  aides: [],
  points_retires: 0,
  aide_suggeree: false,
};
const json = (corps: unknown, statut = 200) => new Response(JSON.stringify(corps), { status: statut });
type Reponse = (chemin: string, options?: RequestInit) => Promise<Response> | Response | undefined;

function afficher(seance: Partial<Seance> = {}, repondre: Reponse = () => undefined) {
  const appels = vi.fn(async (chemin: string, options?: RequestInit) => {
    const propre = await repondre(chemin, options);
    if (propre) return propre;
    if (chemin.endsWith("/diagnostics")) return json(["Paludisme", "Grippe"]);
    return json({ ...BASE, ...seance });
  });
  vi.stubGlobal("fetch", appels);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <EcranSeance id="s1" />
    </QueryClientProvider>,
  );
  return appels;
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal("CSS", { escape: (texte: string) => texte });
  Element.prototype.scrollIntoView = () => {};
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  remplacer.mockReset();
});

describe("écran de séance", () => {
  it("TU12 : n'affiche aucune solution ajoutée par erreur à la réponse", async () => {
    afficher({}, (chemin) =>
      chemin.endsWith("/sessions/s1")
        ? json({ ...BASE, solution: { diagnostic: "Paludisme grave secret" }, examens: [{ ...BASE.examens[0], pertinence: "indispensable" }] })
        : undefined,
    );
    await screen.findByRole("heading", { level: 1 });
    expect(document.body.textContent).not.toMatch(/secret|indispensable/);
  });

  it("affiche « Non disponible » pour une information absente", async () => {
    afficher({ decouvertes: [{ id: "d", rubrique: "mode_de_vie", libelle: "Moustiquaire", valeur: "", disponible: false }] });
    const dossier = await screen.findByRole("region", { name: "Informations du dossier" });
    expect(within(dossier).getByText("Non disponible")).toBeInTheDocument();
  });

  it("envoie les demandes l'une après l'autre", async () => {
    const attente: (() => void)[] = [];
    const appels = afficher({}, (chemin) =>
      chemin.endsWith("/actions") ? new Promise((finir) => attente.push(() => finir(json(BASE)))) : undefined,
    );
    fireEvent.click(await screen.findByRole("button", { name: /Poumons/ }));
    fireEvent.click(screen.getByRole("button", { name: /Goutte épaisse/ }));
    const actions = () => appels.mock.calls.filter(([c]) => c.endsWith("/actions")).length;
    await waitFor(() => expect(actions()).toBe(1));
    attente[0]!();
    await waitFor(() => expect(actions()).toBe(2));
    attente[1]!();
  });

  it("montre la question aussitôt puis la rend si l'envoi échoue", async () => {
    let echouer = () => {};
    afficher({}, (chemin) =>
      chemin.endsWith("/messages") ? new Promise((_, rejeter) => (echouer = () => rejeter(new TypeError("réseau")))) : undefined,
    );
    const champ = await screen.findByLabelText("Votre question");
    fireEvent.change(champ, { target: { value: "Avez-vous mal ?" } });
    fireEvent.submit(champ.closest("form")!);
    expect(await within(screen.getByRole("log")).findByText("Avez-vous mal ?")).toBeInTheDocument();
    expect(champ).toHaveValue("");
    await waitFor(() => {
      echouer();
      expect(champ).toHaveValue("Avez-vous mal ?");
    });
    expect(within(screen.getByRole("log")).queryByText("Avez-vous mal ?")).toBeNull();
  });

  it("propose un indice sans jamais l'ouvrir", async () => {
    const appels = afficher({ aide_suggeree: true });
    expect(await screen.findByText("Un indice peut vous aider")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(appels.mock.calls.some(([c]) => c.endsWith("/hints"))).toBe(false);
  });

  it("ouvre le bilan d'une séance terminée", async () => {
    afficher({ statut: "terminee" });
    await waitFor(() => expect(remplacer).toHaveBeenCalledWith("/apprenant/seance/s1/bilan"));
  });

  it("annonce une séance inconnue", async () => {
    afficher({}, (chemin) => (chemin.endsWith("/sessions/s1") ? json({ code: "introuvable", message: "Séance introuvable." }, 404) : undefined));
    expect(await screen.findByText("Séance introuvable")).toBeInTheDocument();
  });
});
