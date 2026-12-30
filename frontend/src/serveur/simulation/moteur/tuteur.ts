import type { Competence, Difficulte } from "@/contrats";
import { Competence as Competences } from "@/contrats";
import type { CasSimule } from "../types";
import { palier, SEUIL_ACQUIS, suivre } from "./bkt";
import type { Observation } from "./etat";

export const CAS_RECENTS_EXCLUS = 2;
export const COMPETENCES: readonly Competence[] = Competences.options;

const NOMS: Record<Competence, string> = {
  interrogatoire: "l'interrogatoire",
  examen_physique: "l'examen physique",
  choix_examens: "le choix des examens",
  raisonnement: "le raisonnement diagnostique",
  conduite: "la conduite à tenir",
};

export function mesurer(observations: readonly Observation[], competence: Competence, pathologie?: string) {
  const retenues = observations.filter(
    (o) => o.competence === competence && (pathologie === undefined || o.pathologie === pathologie),
  );
  const maitrise = suivre(retenues.map((o) => o.reussite));
  return { maitrise, observations: retenues.length, palier: palier(maitrise, retenues.length) };
}

export function competenceLaPlusFaible(observations: readonly Observation[]): Competence {
  return COMPETENCES.map((competence) => ({ competence, m: mesurer(observations, competence).maitrise })).reduce(
    (min, c) => (c.m < min.m ? c : min),
  ).competence;
}

export function difficulteVisee(maitrise: number): Difficulte {
  if (maitrise < 0.5) return 1;
  return maitrise < SEUIL_ACQUIS ? 2 : 3;
}

/** Matière offerte par le cas pour une compétence, à égalité par ailleurs. */
function richesse({ contenu }: CasSimule, competence: Competence): number {
  switch (competence) {
    case "interrogatoire":
      return contenu.symptomes.length;
    case "examen_physique":
      return contenu.examen_physique.length;
    case "choix_examens":
      return contenu.examens_complementaires.length;
    case "raisonnement":
      return contenu.solution.differentiels.length;
    case "conduite":
      return contenu.solution.conduite_a_tenir.length;
  }
}

export type Choix = { cas: CasSimule; competence: Competence; raison: string };

/**
 * Ordre de choix : difficulté la plus proche du niveau, puis maîtrise la plus basse de la
 * compétence ciblée sur la pathologie du cas, puis richesse du cas pour cette compétence.
 */
export function choisirCas(
  cas: readonly CasSimule[],
  observations: readonly Observation[],
  casVus: readonly string[], // Du plus récent au plus ancien.
): Choix | null {
  const valides = cas.filter((c) => c.statut === "valide");
  const exclus = [casVus.slice(0, CAS_RECENTS_EXCLUS), casVus.slice(0, 1), []];
  const candidats = exclus.map((ids) => valides.filter((c) => !ids.includes(c.id))).find((c) => c.length > 0);
  if (!candidats) return null;

  const competence = competenceLaPlusFaible(observations);
  const mesure = mesurer(observations, competence);
  const visee = difficulteVisee(mesure.maitrise);
  const rang = (c: CasSimule): [number, number, number] => [
    Math.abs(c.difficulte - visee),
    mesurer(observations, competence, c.pathologie).maitrise,
    -richesse(c, competence),
  ];
  const choisi = [...candidats].sort((a, b) => {
    const [ra, rb] = [rang(a), rang(b)];
    return ra[0] - rb[0] || ra[1] - rb[1] || ra[2] - rb[2] || a.code.localeCompare(b.code);
  })[0] as CasSimule;

  const raison =
    mesure.observations === 0
      ? `Ce cas de difficulté ${choisi.difficulte} permet d'évaluer ${NOMS[competence]}, sans mesure à ce jour.`
      : `Ce cas de difficulté ${choisi.difficulte} fait travailler ${NOMS[competence]}, votre point le moins solide pour l'instant.`;
  return { cas: choisi, competence, raison };
}
