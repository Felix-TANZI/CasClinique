import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export type Compte = "apprenant1" | "apprenant2" | "expert.infectio" | "expert.cardio" | "admin";

export async function seConnecter(page: Page, compte: Compte) {
  await page.goto("/connexion");
  await page.getByLabel("Identifiant").fill(compte);
  await page.getByLabel("Mot de passe", { exact: true }).fill(process.env.SIMULATION_MOT_DE_PASSE ?? "");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).not.toHaveURL(/connexion/, { timeout: 30_000 });
}

export async function verifierAccessibilite(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

// La page ne doit jamais défiler horizontalement.
export async function verifierLargeur(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
}
