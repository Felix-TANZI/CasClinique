import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Progression } from "@/contrats";
import { BalanceIndices } from "./balance";
import { ContenuBilan, VueBilan } from "./bilan";
import { BILAN, PROGRESSION } from "./donnees-factices";
import { VueProgression } from "./progression";
import { TableauDeBord } from "./tableau-de-bord";

const pousser = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: pousser }) }));

const repondre = (corps: unknown, statut = 200) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(corps), { status: statut })));
const afficher = (vue: ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{vue}</QueryClientProvider>);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  pousser.mockClear();
});

describe("tableau de bord", () => {
  it("n'affiche jamais 0 % pour une compétence sans observation", async () => {
    repondre(PROGRESSION);
    afficher(<TableauDeBord />);
    expect(await screen.findByText("Pas encore évalué")).toBeVisible();
    expect(screen.queryByRole("img", { name: /^Interrogatoire/ })).toBeNull();
    expect(screen.getByRole("img", { name: "Raisonnement : 97 %" })).toBeInTheDocument();
    expect(screen.getByText("1 obs., provisoire")).toBeVisible();
    expect(screen.getByText("3 observations")).toBeVisible();
    expect(screen.getByRole("link", { name: /Paludisme/ })).toHaveAttribute("href", "/apprenant/seance/s1/bilan");
  });

  it("guide le premier usage", async () => {
    repondre({ ...PROGRESSION, historique: [] } satisfies Progression);
    afficher(<TableauDeBord />);
    expect(await screen.findByText(/votre premier cas est prêt/)).toBeVisible();
    expect(screen.queryByText("Cas terminés")).toBeNull();
  });

  it("propose de reprendre la séance ouverte", async () => {
    repondre({ ...PROGRESSION, seance_en_cours: "s9" } satisfies Progression);
    afficher(<TableauDeBord />);
    expect(await screen.findByRole("link", { name: "Reprendre la séance" })).toHaveAttribute("href", "/apprenant/seance/s9");
    expect(screen.queryByRole("button", { name: "Commencer le cas" })).toBeNull();
  });

  it("affiche l'absence de cas et l'erreur avec réessai", async () => {
    repondre({ ...PROGRESSION, recommandation: null } satisfies Progression);
    const { unmount } = afficher(<TableauDeBord />);
    expect(await screen.findByText("Aucun cas disponible")).toBeVisible();
    unmount();
    repondre({ code: "service_indisponible", message: "Le service ne répond pas." }, 503);
    afficher(<TableauDeBord />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Le service ne répond pas.");
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeVisible();
  });
});

describe("balance des indices", () => {
  it("change de poids avec l'hypothèse", () => {
    render(<BalanceIndices bilan={BILAN} />);
    const poids = (nom: string) => within(screen.getByRole("list", { name: nom })).getAllByRole("listitem");
    expect(poids("Indices pesés pour Paludisme simple")[0]).toHaveTextContent("+3, soutient");
    expect(poids("Indices pesés pour Paludisme simple")[1]).toHaveTextContent("0, neutre");
    fireEvent.click(screen.getByRole("radio", { name: /^Grippe/ }));
    expect(poids("Indices pesés pour Grippe")[0]).toHaveTextContent("−2, contredit");
    expect(screen.getByRole("radio", { name: /^Grippe.*0 pour, 2 contre.*Votre réponse/ })).toBeChecked();
  });

  it("donne l'équivalent en tableau et signale un poids absent", () => {
    render(<BalanceIndices bilan={BILAN} />);
    fireEvent.click(screen.getByRole("button", { name: "Voir en tableau" }));
    const lignes = within(screen.getByRole("table")).getAllByRole("row");
    expect(lignes[1]).toHaveTextContent("TDR positif+3 soutient−2 contredit−1 contredit");
    expect(lignes[2]).toHaveTextContent("Non disponible");
  });

  it("signale une réponse absente des hypothèses pesées", () => {
    render(<BalanceIndices bilan={{ ...BILAN, classement: "faux", reponse: { ...BILAN.reponse, diagnostic: "Angine" } }} />);
    expect(screen.getByText(/« Angine », ne figure pas/)).toBeVisible();
  });
});

describe("bilan", () => {
  it("met la gravité en tête et les commentaires avant le score", () => {
    const { container } = afficher(<ContenuBilan bilan={BILAN} premiere={false} />);
    const texte = container.textContent ?? "";
    const rang = (t: string) => texte.indexOf(t);
    expect(texte.startsWith("Signe de gravité ignoré.")).toBe(true);
    expect(rang("Commentaires")).toBeGreaterThan(rang("Balance des indices"));
    expect(rang("Total35 / 100")).toBeGreaterThan(rang("Commentaires"));
    expect(screen.getByText("−5")).toBeVisible();
  });

  it("reconnaît un diagnostic exact écrit autrement et lit la confiance", () => {
    const reponse = { ...BILAN.reponse, diagnostic: "Accès palustre simple", confiance: 4 };
    afficher(<ContenuBilan bilan={{ ...BILAN, classement: "exact", reponse }} premiere={false} />);
    expect(screen.getByText("Exact")).toBeVisible();
    expect(screen.getByText("Confiance justifiée.")).toBeVisible();
    expect(screen.getByRole("radio", { name: /^Paludisme simple.*Référence.*Votre réponse/ })).toBeChecked();
  });

  it("trie les conduites et sécurise les liens", () => {
    afficher(<ContenuBilan bilan={BILAN} premiere={false} />);
    const groupe = (titre: string) => screen.getByRole("heading", { name: titre }).parentElement;
    expect(groupe("Attendues et choisies")).toHaveTextContent("Traiter");
    expect(groupe("Choisies à tort")).toHaveTextContent("Attendre un mois");
    expect(groupe("Oubliées")).toHaveTextContent("Surveiller");
    const lien = screen.getByRole("link", { name: /Guide du paludisme/ });
    expect(lien).toHaveAttribute("target", "_blank");
    expect(lien).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("n'invente pas de maîtrise avant la première évaluation", () => {
    afficher(<ContenuBilan bilan={BILAN} premiere />);
    expect(screen.getByText("Pas encore évalué")).toBeVisible();
    expect(screen.queryByText("58 %")).toBeNull();
    expect(screen.getByText("23 %")).toBeVisible();
  });

  it("renvoie à la séance quand elle n'est pas terminée", async () => {
    repondre({ code: "seance_en_cours", message: "Le bilan est disponible après la soumission." }, 409);
    afficher(<VueBilan id="s1" />);
    expect(await screen.findByRole("link", { name: "Reprendre la séance" })).toHaveAttribute("href", "/apprenant/seance/s1");
  });
});

describe("progression", () => {
  it("croise pathologies et compétences sans confondre absence et échec", async () => {
    repondre(PROGRESSION);
    afficher(<VueProgression />);
    const tableau = await screen.findByRole("table", { name: "Maîtrise par pathologie et par compétence" });
    expect(within(tableau).getAllByText("Pas encore évalué")).toHaveLength(4);
    expect(within(tableau).getByText("1 obs., provisoire")).toBeInTheDocument();
    expect(screen.getByText("Estimation, pas une note")).toBeVisible();
    expect(screen.getByText("2 fois")).toBeVisible();
  });

  it("invite à terminer un premier cas", async () => {
    repondre({ ...PROGRESSION, historique: [], maitrises: [] } satisfies Progression);
    afficher(<VueProgression />);
    expect(await screen.findByText(/Terminez un premier cas/)).toBeVisible();
  });
});
