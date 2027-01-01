import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FournisseurAvis } from "@/composants/ui";
import { CasDetail, CorrectionCas } from "@/contrats";
// eslint-disable-next-line no-restricted-imports -- Données fictives, pour les tests seulement.
import { CAS_INITIAUX } from "@/serveur/simulation/donnees";
import { EditeurCas } from "./editeur";

const source = CAS_INITIAUX.find((c) => c.code === "INF-002")!;
const initial = CasDetail.parse({ ...source, conduites_leurres: ["Ne rien faire."], synonymes_diagnostic: [] });
let serveur: CasDetail;
let recues: CorrectionCas[];
let conflit: boolean;

beforeEach(() => {
  serveur = initial;
  recues = [];
  conflit = false;
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal("fetch", async (adresse: string, options?: RequestInit) => {
    if (adresse === "/api/specialties") return Response.json([]);
    if (options?.method === "PATCH") {
      const corps = CorrectionCas.parse(JSON.parse(String(options.body)));
      if (conflit) {
        conflit = false;
        serveur = { ...serveur, version: serveur.version + 1, modifie_le: "2027-01-01T10:00:00Z", contenu: { ...serveur.contenu, motif: "Motif d'un collègue" } };
        return Response.json({ code: "version_perimee", message: "Ce cas a été modifié entre-temps." }, { status: 409 });
      }
      recues.push(corps);
      serveur = { ...serveur, version: serveur.version + 1, contenu: corps.contenu, provenance: corps.provenance, modifie_le: "2027-01-01T10:00:00Z" };
    }
    return Response.json(serveur);
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function ouvrir() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <FournisseurAvis>
        <EditeurCas id={initial.id} />
      </FournisseurAvis>
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: "Cas INF-002" });
}
const ecrire = (libelle: string, valeur: string) => fireEvent.change(screen.getByLabelText(libelle), { target: { value: valeur } });

it("enregistre la correction et relit un champ suspect", async () => {
  await ouvrir();
  expect(screen.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
  ecrire("Motif", "Fièvre depuis dix jours");
  fireEvent.click(screen.getAllByRole("checkbox", { name: /^Relu et traité/ })[0]!);
  fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
  fireEvent.click(await screen.findByRole("button", { name: "Enregistrer la version 2" }));
  await screen.findByText("Version 2 enregistrée.");
  expect(recues[0]).toMatchObject({ version: 1, champs_suspects_traites: [initial.champs_suspects[0]!.id], contenu: { motif: "Fièvre depuis dix jours" } });
  expect(screen.queryByText("Modifications non enregistrées")).not.toBeInTheDocument();
});

it("empêche de valider avec une saisie non enregistrée ou des champs suspects", async () => {
  await ouvrir();
  expect(screen.getByRole("button", { name: "Valider" })).toBeDisabled();
  expect(screen.getByText("Relisez tous les champs suspects avant de valider.")).toBeInTheDocument();
  ecrire("Motif", "Autre motif");
  expect(screen.getByText("Enregistrez vos modifications avant de décider.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Rejeter" })).toBeDisabled();
});

it("garde la saisie après un conflit, puis la rappelle après le rechargement", async () => {
  conflit = true;
  await ouvrir();
  ecrire("Profession", "Élève");
  fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
  fireEvent.click(await screen.findByRole("button", { name: "Enregistrer la version 2" }));
  fireEvent.click(await screen.findByRole("button", { name: "Recharger le cas" }));
  expect(screen.getByLabelText("Profession")).toHaveValue("Élève");
  const fenetre = screen.getByRole("dialog", { name: "Recharger la dernière version" });
  expect(within(fenetre).getByText(/Élève/)).toBeInTheDocument();
  fireEvent.click(within(fenetre).getByRole("button", { name: "Recharger" }));
  await waitFor(() => expect(screen.getByLabelText("Motif")).toHaveValue("Motif d'un collègue"));
  expect(screen.getByLabelText("Profession")).toHaveValue("");
  expect(screen.getByText(/Votre saisie avant le rechargement/)).toBeInTheDocument();
  expect(screen.getByText(/Élève/)).toBeInTheDocument();
});

it("avertit avant de suivre un lien avec une saisie en cours", async () => {
  await ouvrir();
  const question = vi.spyOn(window, "confirm").mockReturnValue(false);
  const lien = screen.getByRole("link", { name: "Retour aux cas" });
  ecrire("Motif", "Autre motif");
  expect(fireEvent.click(lien)).toBe(false);
  expect(question).toHaveBeenCalledOnce();
  ecrire("Motif", initial.contenu.motif);
  question.mockClear();
  lien.addEventListener("click", (e) => e.preventDefault());
  fireEvent.click(lien);
  expect(question).not.toHaveBeenCalled();
});

it("montre un défaut et refuse l'envoi", async () => {
  await ouvrir();
  ecrire("Motif", " ");
  fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
  expect(await screen.findByText("À corriger avant d’enregistrer :")).toBeInTheDocument();
  expect(screen.getByLabelText("Motif")).toBeInvalid();
  expect(screen.getByLabelText("Motif")).toHaveFocus();
  expect(recues).toEqual([]);
});
