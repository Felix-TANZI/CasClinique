import type { Bilan, Competence, SaisieDiagnostic } from "@/contrats";
import type { CasSimule } from "../types";
import { rubriquesInterrogeables } from "./dossier";
import { refusMetier } from "./erreurs";
import type { SeanceInterne } from "./etat";
import { signesIgnores } from "./gravite";
import { arrondir, cle, uniques } from "./texte";

export type Classement = Bilan["classement"];
export const PENALITE_AIDE = 5;
const SEUIL_REUSSITE = 0.7;
const SEUIL_EXPLORATION = 0.6;
const PART_PAR_DEFAUT = 5; // Retrait par choix inutile quand rien n'est attendu.

const variantes = (nom: string) => [cle(nom), cle(nom.replace(/\([^)]*\)/g, " "))].filter(Boolean);
const memeNom = (saisie: string, reference: string) => {
  const attendues = variantes(reference);
  return variantes(saisie).some((v) => attendues.includes(v));
};

export function classer(saisie: string, cas: CasSimule): Classement {
  const { diagnostic, differentiels } = cas.contenu.solution;
  if ([diagnostic, ...cas.synonymes_diagnostic].some((nom) => memeNom(saisie, nom))) return "exact";
  return differentiels.some((nom) => memeNom(saisie, nom)) ? "differentiel" : "faux";
}

/** Bonnes réponses au prorata, moins une part par mauvaise réponse, plancher à zéro. */
export function pointsAvecRetrait(maximum: number, attendus: number, bons: number, mauvais: number): number {
  const part = attendus > 0 ? maximum / attendus : PART_PAR_DEFAUT;
  const base = attendus > 0 ? bons * part : maximum;
  return arrondir(Math.max(0, base - mauvais * part), 2);
}

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

export function calculerBareme(seance: SeanceInterne, reponse: SaisieDiagnostic) {
  const { cas } = seance;
  const { solution } = cas.contenu;
  const inconnue = reponse.conduites.find((id) => !seance.conduites.some((c) => c.id === id));
  if (inconnue) throw refusMetier("conduite_inconnue", "Une conduite choisie ne fait pas partie de la liste.");

  const reponseDonnee = seance.aides.some((a) => a.niveau === 4);
  const classement = classer(reponse.diagnostic, cas);
  const exact = classement === "exact" && !reponseDonnee;

  const estCite = (d: string) => reponse.differentiels.some((saisi) => memeNom(saisi, d));
  const cites = solution.differentiels.filter(estCite);
  const oublies = solution.differentiels.filter((d) => !estCite(d));
  const pointsDifferentiels = solution.differentiels.length
    ? arrondir((20 * cites.length) / solution.differentiels.length, 2)
    : 20;

  const demandes = new Set(seance.examens.filter((e) => e.demande).map((e) => e.source_id));
  const examens = cas.contenu.examens_complementaires;
  const indispensables = examens.filter((e) => e.pertinence === "indispensable");
  const faits = indispensables.filter((e) => demandes.has(e.id));
  const nonFaits = indispensables.filter((e) => !demandes.has(e.id));
  const inutiles = examens.filter((e) => e.pertinence === "inutile" && demandes.has(e.id));

  const choisies = seance.conduites.filter((c) => reponse.conduites.includes(c.id));
  const attendues = seance.conduites.filter((c) => c.attendue);
  const bonnes = choisies.filter((c) => c.attendue);
  const leurres = choisies.filter((c) => !c.attendue);

  const bareme: Bilan["bareme"] = [
    {
      critere: "diagnostic",
      points: exact ? 40 : 0,
      maximum: 40,
      acquis: exact ? [solution.diagnostic] : [],
      manques: exact ? [] : [solution.diagnostic],
      commentaire: reponseDonnee
        ? "Le raisonnement complet a été donné par l'aide de niveau 4 : aucun point n'est compté."
        : { exact: "Le diagnostic correspond à la référence.", differentiel: "Ce diagnostic était à discuter, mais un autre explique mieux le tableau.", faux: "Le tableau oriente vers un autre diagnostic." }[classement],
    },
    {
      critere: "differentiels",
      points: pointsDifferentiels,
      maximum: 20,
      acquis: cites,
      manques: oublies,
      commentaire: oublies.length ? `${pluriel(oublies.length, "hypothèse")} de la référence à discuter aussi.` : "Toutes les hypothèses de la référence sont discutées.",
    },
    {
      critere: "examens",
      points: pointsAvecRetrait(20, indispensables.length, faits.length, inutiles.length),
      maximum: 20,
      acquis: faits.map((e) => e.nom),
      manques: nonFaits.map((e) => e.nom),
      commentaire: `${faits.length} sur ${pluriel(indispensables.length, "examen")} indispensables, ${pluriel(inutiles.length, "examen")} sans apport ici.`,
    },
    {
      critere: "conduite",
      points: pointsAvecRetrait(20, attendues.length, bonnes.length, leurres.length),
      maximum: 20,
      acquis: bonnes.map((c) => c.libelle),
      manques: attendues.filter((c) => !bonnes.includes(c)).map((c) => c.libelle),
      commentaire: `${bonnes.length} sur ${pluriel(attendues.length, "conduite")} attendues, ${pluriel(leurres.length, "choix").replace("choixs", "choix")} à écarter.`,
    },
  ];

  const hypotheses = uniques([...seance.hypotheses_emises, reponse.diagnostic, ...reponse.differentiels]);
  const erreurs: Bilan["erreurs"] = [];
  if (nonFaits.length > 0) {
    erreurs.push({ type: "conclusion_prematuree", detail: `Conclusion posée sans : ${nonFaits.map((e) => e.nom).join(", ")}.` });
  } else if (hypotheses.length <= 1) {
    erreurs.push({ type: "conclusion_prematuree", detail: "Une seule hypothèse a été envisagée. Quel élément pourrait la contredire ?" });
  }
  if (oublies.length > 0) erreurs.push({ type: "differentiel_oublie", detail: `À discuter aussi : ${oublies.join(", ")}.` });
  if (inutiles.length > 0) {
    erreurs.push({ type: "examen_inutile", detail: `Sans effet sur la décision ici : ${inutiles.map((e) => e.nom).join(", ")}.` });
  }
  const explores = [
    ...seance.decouvertes.filter((d) => d.disponible).map((d) => d.id),
    ...[...demandes].map((id) => `examens-${id}`),
  ];
  const ignores = signesIgnores(cas, explores, reponse.justification);
  if (ignores.length > 0) {
    erreurs.push({ type: "signe_gravite_ignore", detail: `Présent dans ce cas, ni recherché ni mentionné : ${ignores.join(", ")}.` });
  }

  const retires = seance.aides.length * PENALITE_AIDE;
  const total = bareme.reduce((somme, b) => somme + b.points, 0);
  return { bareme, classement, erreurs, points_retires: retires, score: Math.max(0, arrondir(total - retires)) };
}

/** Une compétence sans matière dans le cas ne donne aucune observation. */
export function observer(seance: SeanceInterne, bareme: Bilan["bareme"]): { competence: Competence; reussite: boolean }[] {
  const points = (critere: Bilan["bareme"][number]["critere"]) => bareme.find((b) => b.critere === critere)?.points ?? 0;
  const sortie: { competence: Competence; reussite: boolean }[] = [];
  const attendues = rubriquesInterrogeables(seance.cas.contenu);
  if (attendues.length > 0) {
    const vues = attendues.filter((r) => seance.decouvertes.some((d) => d.rubrique === r && d.disponible));
    sortie.push({ competence: "interrogatoire", reussite: vues.length / attendues.length >= SEUIL_EXPLORATION });
  }
  const physiques = seance.examens_physiques;
  if (physiques.length > 0) {
    const part = physiques.filter((e) => e.demande).length / physiques.length;
    sortie.push({ competence: "examen_physique", reussite: part >= SEUIL_EXPLORATION });
  }
  const aideTotale = seance.aides.some((a) => a.niveau === 4);
  sortie.push(
    { competence: "choix_examens", reussite: points("examens") >= 20 * SEUIL_REUSSITE },
    { competence: "raisonnement", reussite: !aideTotale && points("diagnostic") + points("differentiels") >= 60 * SEUIL_REUSSITE },
    { competence: "conduite", reussite: points("conduite") >= 20 * SEUIL_REUSSITE },
  );
  return sortie;
}
