// @vitest-environment node
import { beforeEach, expect, it } from "vitest";
import type { Seance, SessionOuverte } from "@/contrats";
import { reinitialiserSimulation, traiterRequeteSimulee, type RequeteSimulee } from "./index";
import { MOT_DE_PASSE } from "./moteur/factices";

beforeEach(async () => {
  process.env.SIMULATION_MOT_DE_PASSE = MOT_DE_PASSE;
  await reinitialiserSimulation();
});

it("relie les données livrées au moteur et conserve l'état entre deux appels", async () => {
  const appeler = (methode: RequeteSimulee["methode"], chemin: string, corps: unknown = null, jeton: string | null = null) =>
    traiterRequeteSimulee({ methode, chemin, corps, jeton, parametres: new URLSearchParams() });
  const connexion = await appeler("POST", "/auth/login", { identifiant: "apprenant1", mot_de_passe: MOT_DE_PASSE });
  const { jeton } = connexion.corps as SessionOuverte;
  const seance = (await appeler("POST", "/sessions", null, jeton)).corps as Seance;
  expect(seance.cas.difficulte).toBe(1);
  expect((await appeler("GET", `/sessions/${seance.id}`, null, jeton)).corps).toEqual(seance);
});
