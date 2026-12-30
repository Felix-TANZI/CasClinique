import type { Palier } from "@/contrats";

export const PARAMETRES_BKT = { erreur: 0.1, hasard: 0.2, apprentissage: 0.1, initiale: 0.2 } as const;
export const SEUIL_ACQUIS = 0.95;
export const OBSERVATIONS_ACQUIS = 3;

const borner = (valeur: number) => Math.min(1, Math.max(0, valeur));

export function actualiser(maitrise: number, reussite: boolean): number {
  const { erreur, hasard, apprentissage } = PARAMETRES_BKT;
  const avant = borner(maitrise);
  const sachant = avant * (reussite ? 1 - erreur : erreur);
  const ignorant = (1 - avant) * (reussite ? hasard : 1 - hasard);
  const apres = sachant / (sachant + ignorant);
  return borner(apres + (1 - apres) * apprentissage);
}

export const suivre = (reussites: readonly boolean[]): number =>
  reussites.reduce<number>(actualiser, PARAMETRES_BKT.initiale);

/**
 * Point fixe bas après un échec (environ 0,114). Au-dessous, l'apprentissage dépasse la baisse
 * due à l'échec ; une trace partie de 0,20 reste toujours au-dessus.
 */
export const POINT_FIXE_BAS = suivre(Array<boolean>(200).fill(false));

export function palier(maitrise: number, observations: number): Palier {
  if (observations === 0) return "non_evalue";
  if (maitrise < 0.5) return "a_travailler";
  return maitrise >= SEUIL_ACQUIS && observations >= OBSERVATIONS_ACQUIS ? "acquis" : "en_cours";
}
