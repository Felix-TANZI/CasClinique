import { describe, expect, it } from "vitest";
import { lireAdresse, modifierAdresse, versFiltre } from "./filtre";

describe("filtres gardés dans l'adresse", () => {
  it("affiche les cas à vérifier par défaut et ignore les valeurs inconnues", () => {
    expect(lireAdresse(new URLSearchParams("statut=x&difficulte=9&page=0&tri=z"))).toMatchObject({ statut: "a_verifier", tri: "modifie_le", page: 1 });
    expect(versFiltre(lireAdresse(new URLSearchParams("statut=tous"))).statut).toBeUndefined();
  });
  it("revient à la première page quand un filtre change", () => {
    expect(modifierAdresse(new URLSearchParams("page=3&statut=tous"), { difficulte: "2" })).toBe("statut=tous&difficulte=2");
    expect(modifierAdresse(new URLSearchParams("statut=tous"), { page: "2" })).toBe("statut=tous&page=2");
  });
});
