import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Seance } from "@/contrats";
import { EcranSeance } from "./seance";

const routeur = { push: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => routeur }));

const base: Seance = {
  id: "s1",
  statut: "en_cours",
  cas: { code: "INF-001", fictif: true, specialite: "Infectiologie", difficulte: 1, motif: "Fièvre" },
  raison_du_choix: "Raison",
  commencee_le: "2027-01-01T10:00:00Z",
  decouvertes: [{ id: "d1", rubrique: "symptomes", libelle: "Toux", valeur: "", disponible: false }],
  messages: [],
  examens_physiques: [{ id: "p1", nom: "Poumons", demande: false }],
  examens: [{ id: "e1", nom: "Hémoglobine", demande: true }],
  conduites_proposees: [{ id: "c1", libelle: "Hydrater" }],
  hypotheses: ["Grippe", "Dengue"],
  aides: [],
  points_retires: 0,
  aide_suggeree: false,
};

type Appel = { chemin: string; methode: string; corps: unknown };
let appels: Appel[];
let repondre: (a: Appel) => { statut?: number; corps: unknown };

beforeEach(() => {
  appels = [];
  repondre = () => ({ corps: base });
  routeur.replace.mockClear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    if (url === "/api/diagnostics") return Response.json(["Grippe"]);
    const appel = { chemin: url, methode: init.method ?? "GET", corps: init.body ? JSON.parse(String(init.body)) : undefined };
    appels.push(appel);
    const { statut = 200, corps } = repondre(appel);
    return Response.json(corps, { status: statut });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ouvrir = async () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <EcranSeance id="s1" />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.queryByText(/Ouverture du dossier/)).toBeNull());
};
const ecritures = () => appels.filter((a) => a.methode === "POST");

test("une information absente s'affiche « Non disponible »", async () => {
  await ouvrir();
  expect(screen.getByText("Non disponible")).toBeInTheDocument();
});

test("un examen déjà demandé ne repart pas", async () => {
  await ouvrir();
  fireEvent.click(screen.getByRole("button", { name: /Hémoglobine/ }));
  expect(ecritures()).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: /Poumons/ }));
  await waitFor(() => expect(ecritures()).toEqual([{ chemin: "/api/sessions/s1/actions", methode: "POST", corps: { type: "examen_physique", cible: "p1" } }]));
});

test("la question reste dans le champ si l'envoi échoue, et s'efface s'il réussit", async () => {
  await ouvrir();
  const champ = screen.getByLabelText("Votre question");
  repondre = (a) => (a.methode === "POST" ? { statut: 503, corps: { code: "x", message: "Panne" } } : { corps: base });
  fireEvent.change(champ, { target: { value: "Avez-vous mal ?" } });
  fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Envoyer" })).toBeEnabled());
  expect(champ).toHaveValue("Avez-vous mal ?");
  repondre = () => ({ corps: base });
  fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
  await waitFor(() => expect(champ).toHaveValue(""));
});

test("une séance terminée renvoie au bilan", async () => {
  repondre = () => ({ corps: { ...base, statut: "terminee" } });
  await ouvrir();
  await waitFor(() => expect(routeur.replace).toHaveBeenCalledWith("/apprenant/seance/s1/bilan"));
});

test("le diagnostic incomplet n'est pas envoyé, le diagnostic complet demande confirmation", async () => {
  await ouvrir();
  fireEvent.click(screen.getByRole("button", { name: /Conclure/ }));
  fireEvent.click(screen.getByRole("button", { name: "Soumettre" }));
  expect(screen.getByText("Indiquez votre diagnostic.")).toBeInTheDocument();
  expect(screen.getByText("Choisissez au moins une conduite à tenir.")).toBeInTheDocument();
  expect(screen.getByText("Indiquez votre niveau de confiance.")).toBeInTheDocument();
  expect(screen.getByLabelText("Diagnostic retenu")).toHaveFocus();

  fireEvent.change(screen.getByLabelText("Diagnostic retenu"), { target: { value: "Grippe" } });
  // « Grippe » est le diagnostic retenu : seule la dengue se propose comme différentiel.
  const groupe = screen.getByRole("group", { name: /différentiels/ });
  expect(within(groupe).queryByRole("button", { name: "Grippe" })).toBeNull();
  fireEvent.click(within(groupe).getByRole("button", { name: "Dengue" }));
  fireEvent.change(screen.getByLabelText("Justification"), { target: { value: "Fièvre et courbatures depuis deux jours." } });
  fireEvent.click(screen.getByLabelText("Hydrater"));
  fireEvent.click(screen.getByLabelText("Assez sûr"));
  fireEvent.click(screen.getByRole("button", { name: "Soumettre" }));
  expect(ecritures()).toEqual([]);

  repondre = () => ({ statut: 503, corps: { code: "x", message: "Panne du service" } });
  fireEvent.click(screen.getByRole("button", { name: "Terminer et voir le bilan" }));
  await screen.findByText("Panne du service");
  expect(ecritures()[0]).toEqual({
    chemin: "/api/sessions/s1/diagnosis",
    methode: "POST",
    corps: { diagnostic: "Grippe", differentiels: ["Dengue"], justification: "Fièvre et courbatures depuis deux jours.", conduites: ["c1"], confiance: 3 },
  });
  // Après une panne, rien de ce qui a été saisi n'est perdu.
  expect(screen.getByLabelText("Diagnostic retenu")).toHaveValue("Grippe");
});
