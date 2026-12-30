import "server-only";
import { CAS_INITIAUX, DIAGNOSTICS_GENERAUX, SPECIALITES_INITIALES } from "./donnees";
import { reinitialiser } from "./moteur/depot";
import type { DonneesInitiales } from "./moteur/etat";
import { traiter } from "./moteur/routes";
import type { ReponseSimulee, RequeteSimulee } from "./types";

export type { ReponseSimulee, RequeteSimulee } from "./types";

const DONNEES: DonneesInitiales = {
  cas: CAS_INITIAUX,
  specialites: SPECIALITES_INITIALES,
  diagnostics: DIAGNOSTICS_GENERAUX,
};

export const traiterRequeteSimulee = (requete: RequeteSimulee): Promise<ReponseSimulee> => traiter(DONNEES, requete);

/** Réservé aux tests. */
export async function reinitialiserSimulation(options: { horloge?: () => number } = {}): Promise<void> {
  await reinitialiser(DONNEES, options);
}
