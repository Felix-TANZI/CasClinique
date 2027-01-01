import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { Comptes } from "./comptes";
import { Extractions } from "./extractions";
import { Journal } from "./journal";
import { Specialites } from "./specialites";

const compte = (id: string, role: string, specialite_id: string | null = null) =>
  ({ id, identifiant: id, nom_affiche: `Nom ${id}`, role, specialite_id, actif: true, derniere_connexion: null });
const extraction = (statut: string) => ({
  id: "x", statut, lancee_le: "2027-01-01T10:00:00Z", terminee_le: null, auteur: "Admin", consultations_lues: 0,
  cas_crees: 0, doublons_ignores: 0, champs_suspects: 0, erreurs: [{ code: "a", message: "Agent injoignable" }],
});
const LISTES: Record<string, unknown> = {
  "GET /api/users": [compte("admin", "administrateur"), compte("eve", "expert", "cardio")],
  "GET /api/specialties": [{ id: "cardio", nom: "Cardiologie", pathologies: ["HTA"], nombre_cas: 3, active: true }],
};
let reponses: Record<string, unknown>;
let refus: { code: string; message: string } | null;
const appels: { route: string; corps: unknown }[] = [];
const ecritures = () => appels.filter((a) => !a.route.startsWith("GET"));

beforeAll(() => {
  // jsdom ne connaît pas les fenêtres modales.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
beforeEach(() => {
  reponses = { ...LISTES };
  refus = null;
  appels.length = 0;
  vi.stubGlobal("fetch", async (adresse: string, options: RequestInit = {}) => {
    const route = `${options.method ?? "GET"} ${adresse}`;
    appels.push({ route, corps: options.body ? JSON.parse(String(options.body)) : undefined });
    if (refus && options.method !== "GET") return Response.json(refus, { status: 409 });
    return Response.json(reponses[route] ?? compte("nouveau", "apprenant"));
  });
});
afterEach(cleanup);

const afficher = (ecran: ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ecran}</QueryClientProvider>);
const saisir = (libelle: string, value: string) => fireEvent.change(screen.getByLabelText(libelle), { target: { value } });
const cliquer = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

test("l’administrateur ne peut ni se désactiver ni changer son rôle", async () => {
  afficher(<Comptes monId="admin" />);
  fireEvent.click(await screen.findByRole("button", { name: "Modifier Nom admin" }));
  expect(screen.queryByRole("button", { name: "Désactiver Nom admin" })).toBeNull();
  expect(screen.getByLabelText("Rôle")).toBeDisabled();
  saisir("Nom affiché", "Chef");
  cliquer("Enregistrer");
  await waitFor(() => expect(ecritures()).toEqual([{ route: "PATCH /api/users/admin", corps: { nom_affiche: "Chef" } }]));
});

test("un expert sans spécialité est refusé avant l’envoi, au bon champ", async () => {
  afficher(<Comptes monId="admin" />);
  await screen.findByText("Nom eve");
  cliquer("Créer un compte");
  saisir("Identifiant", "expert.neuf");
  saisir("Nom affiché", "Expert neuf");
  saisir("Mot de passe", "douze-caracteres");
  saisir("Rôle", "expert");
  cliquer("Créer");
  expect(screen.getByLabelText("Spécialité")).toHaveAccessibleDescription("Un expert doit avoir une spécialité.");
  expect(screen.getByLabelText("Spécialité")).toHaveFocus();
  expect(ecritures()).toEqual([]);
  saisir("Spécialité", "cardio");
  cliquer("Créer");
  await waitFor(() => expect(ecritures()[0]?.corps).toMatchObject({ role: "expert", specialite_id: "cardio" }));
});

test("quitter le rôle d’expert retire la spécialité", async () => {
  afficher(<Comptes monId="admin" />);
  fireEvent.click(await screen.findByRole("button", { name: "Modifier Nom eve" }));
  saisir("Rôle", "apprenant");
  cliquer("Enregistrer");
  await waitFor(() => expect(ecritures()[0]?.corps).toEqual({ nom_affiche: "Nom eve", role: "apprenant", specialite_id: null }));
});

test("un identifiant déjà pris s’affiche sur le champ", async () => {
  refus = { code: "identifiant_pris", message: "Cet identifiant est déjà utilisé." };
  afficher(<Comptes monId="admin" />);
  await screen.findByText("Nom eve");
  cliquer("Créer un compte");
  saisir("Identifiant", "eve");
  saisir("Nom affiché", "Eve");
  saisir("Mot de passe", "douze-caracteres");
  cliquer("Créer");
  await waitFor(() => expect(screen.getByLabelText("Identifiant")).toHaveAccessibleDescription(refus!.message));
});

test("la désactivation demande confirmation", async () => {
  afficher(<Comptes monId="admin" />);
  fireEvent.click(await screen.findByRole("button", { name: "Désactiver Nom eve" }));
  expect(ecritures()).toEqual([]);
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Désactiver" }));
  await waitFor(() => expect(ecritures()).toEqual([{ route: "PATCH /api/users/eve", corps: { actif: false } }]));
});

test("les pathologies s’écrivent une par ligne, sans ligne vide", async () => {
  reponses["PATCH /api/specialties/cardio"] = (LISTES["GET /api/specialties"] as unknown[])[0];
  afficher(<Specialites />);
  fireEvent.click(await screen.findByRole("button", { name: "Modifier Cardiologie" }));
  saisir("Pathologies", " HTA \n\nInfarctus\n");
  cliquer("Enregistrer");
  await waitFor(() => expect(ecritures()[0]?.corps).toEqual({ nom: "Cardiologie", pathologies: ["HTA", "Infarctus"] }));
});

test("une extraction en cours bloque le lancement ; finie, elle le permet", async () => {
  reponses["GET /api/extractions"] = [extraction("en_cours")];
  const { unmount } = afficher(<Extractions />);
  expect(await screen.findByText("En cours")).toBeVisible();
  expect(screen.getByRole("button", { name: "Lancer une extraction" })).toBeDisabled();
  unmount();
  reponses["GET /api/extractions"] = [extraction("echouee")];
  afficher(<Extractions />);
  expect(await screen.findByText("Agent injoignable")).toBeVisible();
  expect(screen.getByRole("button", { name: "Lancer une extraction" })).toBeEnabled();
});

test("changer de filtre ramène à la première page", async () => {
  const element = { id: "1", date: "2027-01-01T10:00:00Z", acteur: "admin", role: "administrateur", action: "compte", cible: "eve", resultat: "succes" };
  const page = (n: number) => ({ elements: [element], total: 45, page: n });
  reponses["GET /api/audit?page=1&taille=20"] = page(1);
  reponses["GET /api/audit?page=2&taille=20"] = page(2);
  reponses["GET /api/audit?action=compte&page=1&taille=20"] = page(1);
  afficher(<Journal />);
  await screen.findByText("Page 1 sur 3");
  cliquer("Page suivante");
  await screen.findByText("Page 2 sur 3");
  saisir("Filtrer par action", "compte");
  await screen.findByText("Page 1 sur 3");
  await waitFor(() => expect(appels.at(-1)?.route).toBe("GET /api/audit?action=compte&page=1&taille=20"));
});
