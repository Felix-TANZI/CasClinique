import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { Specialite, Utilisateur } from "@/contrats";
import { FormulaireCompte } from "./formulaire-compte";

const specialites: Specialite[] = [
  { id: "cardio", nom: "Cardiologie", pathologies: [], nombre_cas: 3, active: true },
  { id: "ancienne", nom: "Ancienne", pathologies: [], nombre_cas: 0, active: false },
];
const compte: Utilisateur = { id: "u1", identifiant: "expert.a", nom_affiche: "Expert A", role: "expert", specialite_id: "ancienne", actif: true, derniere_connexion: null };

const afficher = (cible: Utilisateur | null, moi = "autre") => {
  const envoi = vi.fn<(adresse: string, options: RequestInit) => Promise<Response>>(async () => Response.json(cible ?? compte));
  vi.stubGlobal("fetch", envoi);
  const fermer = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FormulaireCompte compte={cible} moi={moi} specialites={specialites} fermer={fermer} />
    </QueryClientProvider>,
  );
  return { envoi, fermer };
};
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("la spécialité n'est demandée qu'à un expert et une spécialité inactive n'est pas proposée", () => {
  const { envoi } = afficher(null);
  expect(screen.queryByLabelText("Spécialité")).toBeNull();
  fireEvent.change(screen.getByLabelText("Rôle"), { target: { value: "expert" } });
  expect(screen.getByRole("option", { name: "Cardiologie" })).toBeInTheDocument();
  expect(screen.queryByRole("option", { name: "Ancienne" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Créer le compte" }));
  expect(screen.getByText("Choisissez la spécialité de l’expert.")).toBeInTheDocument();
  expect(envoi).not.toHaveBeenCalled();
});

test("changer de rôle retire la spécialité", async () => {
  const { envoi, fermer } = afficher(compte);
  expect(screen.getByLabelText("Spécialité")).toHaveValue("ancienne");
  fireEvent.change(screen.getByLabelText("Rôle"), { target: { value: "apprenant" } });
  fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
  await waitFor(() => expect(fermer).toHaveBeenCalled());
  expect(JSON.parse(String(envoi.mock.calls[0]![1].body))).toEqual({ nom_affiche: "Expert A", role: "apprenant", specialite_id: null });
});

test("son propre compte garde son rôle", async () => {
  const { envoi, fermer } = afficher({ ...compte, role: "administrateur", specialite_id: null }, "u1");
  expect(screen.getByLabelText("Rôle")).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
  await waitFor(() => expect(fermer).toHaveBeenCalled());
  expect(JSON.parse(String(envoi.mock.calls[0]![1].body))).toEqual({ nom_affiche: "Expert A" });
});
