import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ouvrir, type Brouillon } from "./brouillon";
import { CAS_EXEMPLE } from "./cas-exemple";
import { ContexteEditeur } from "./contexte";
import { GrillePoids } from "./grille-poids";
import { PanneauSection } from "./sections";
import { PanneauSuspects } from "./suspects";

const aller = vi.fn();
function Cadre({ children }: { children: ReactNode }) {
  const [brouillon, changer] = useState<Brouillon>(() => ouvrir(CAS_EXEMPLE));
  const suspects = CAS_EXEMPLE.champs_suspects.filter((s) => !brouillon.traites.includes(s.id));
  return <ContexteEditeur value={{ brouillon, changer, erreurs: {}, suspects, aller }}>{children}</ContexteEditeur>;
}
afterEach(cleanup);

describe("éditeur de cas", () => {
  it("surligne l'extrait suspect et compte les relectures", () => {
    render(<PanneauSuspects suspects={CAS_EXEMPLE.champs_suspects} />, { wrapper: Cadre });
    const motif = within(screen.getByRole("article", { name: "Motif de consultation" }));
    expect(motif.getByText("[NOM MASQUÉ]").tagName).toBe("MARK");
    expect(screen.getByText("2 à relire")).toBeInTheDocument();
    fireEvent.click(motif.getByLabelText("Traité après relecture"));
    expect(screen.getByText("1 à relire")).toBeInTheDocument();
    fireEvent.click(motif.getByRole("button", { name: "Aller au champ" }));
    expect(aller).toHaveBeenCalledWith("motif");
  });

  it("demande une source dès qu'un champ absent est rempli", () => {
    render(<PanneauSection section="donnees_personnelles" />, { wrapper: Cadre });
    expect(screen.queryByLabelText(/Source médicale/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Profession"), { target: { value: "Élève" } });
    expect(screen.getByLabelText("Source médicale de l’ajout, Données personnelles, Profession")).toBeInTheDocument();
  });

  it("donne un signe à chaque poids et suit le nom des hypothèses", () => {
    render(<GrillePoids />, { wrapper: Cadre });
    const poids = screen.getByLabelText("Poids de l’indice n° 1 pour Hypothèse C");
    expect(poids).toHaveDisplayValue("−2");
    fireEvent.change(poids, { target: { value: "3" } });
    expect(poids).toHaveDisplayValue("+3");
  });

  it("retire la ligne demandée", () => {
    render(<PanneauSection section="symptomes" />, { wrapper: Cadre });
    fireEvent.click(screen.getByRole("button", { name: "Supprimer symptôme n° 1" }));
    expect(screen.getAllByLabelText("Symptôme").map((c) => (c as HTMLTextAreaElement).value)).toEqual(["Toux", "Fatigue"]);
  });
});
