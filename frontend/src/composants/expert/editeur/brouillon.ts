import { Source, type CasDetail, type ContenuCas, type CorrectionCas, type Difficulte, type Pertinence, type Provenance } from "@/contrats";
import { ecrire, estVide, lire, lireTexte, type CheminTexte } from "./chemins";
import { CHEMINS_LISTES, SECTIONS, ORDRE, definition, sous, type CheminListe, type Section } from "./structure";

// `nouvelle` : ajout de cette saisie. `avant` : état à rétablir si un champ vidé est rempli de nouveau.
export type Trace = Provenance & { nouvelle?: boolean; avant?: Trace | null };
export type Brouillon = {
  pathologie: string;
  difficulte: Difficulte;
  contenu: ContenuCas;
  provenance: Trace[];
  traites: string[];
  // Une valeur par ligne ; null si l'API ne les fournit pas.
  conduites_leurres: string | null;
  synonymes_diagnostic: string | null;
};
export type Erreurs = Record<string, string>;

const HORS_CONTENU = ["pathologie", "difficulte", "conduites_leurres", "synonymes_diagnostic"];
const SANS_SOURCE = ["solution.sources", "solution.aides", ...HORS_CONTENU];
export const sansSource = (champ: string) => champ.endsWith(".poids") || SANS_SOURCE.some((r) => sous(champ, r));

export const hypotheses = ({ solution }: ContenuCas) => [solution.diagnostic, ...solution.differentiels];

// Les poids suivent la position des hypothèses, jamais leur nom : une saisie ne peut pas les mélanger.
const aligner = (contenu: ContenuCas): ContenuCas => ({
  ...contenu,
  antecedents_medicaux: {
    ...contenu.antecedents_medicaux,
    obstetricaux: contenu.antecedents_medicaux.obstetricaux ?? { nombre_grossesses: null, date: null },
  },
  solution: {
    ...contenu.solution,
    indices_cles: contenu.solution.indices_cles.map((indice) => ({
      ...indice,
      poids: hypotheses(contenu).map((hypothese) => ({ hypothese, valeur: indice.poids.find((p) => p.hypothese === hypothese)?.valeur ?? 0 })),
    })),
  },
});

export const ouvrir = (cas: CasDetail): Brouillon => ({
  pathologie: cas.pathologie,
  difficulte: cas.difficulte,
  contenu: aligner(cas.contenu),
  provenance: cas.provenance,
  traites: [],
  conduites_leurres: cas.conduites_leurres?.join("\n") ?? null,
  synonymes_diagnostic: cas.synonymes_diagnostic?.join("\n") ?? null,
});

const parLigne = (texte: string) => texte.split("\n").map((l) => l.trim()).filter(Boolean);

type Poids = ContenuCas["solution"]["indices_cles"][number]["poids"];
const surPoids = (contenu: ContenuCas, changer: (poids: Poids) => Poids): ContenuCas => ({
  ...contenu,
  solution: { ...contenu.solution, indices_cles: contenu.solution.indices_cles.map((i) => ({ ...i, poids: changer(i.poids) })) },
});

const rangHypothese = (chemin: string) => {
  if (chemin === "solution.diagnostic") return 0;
  const rang = /^solution\.differentiels\.(\d+)$/.exec(chemin)?.[1];
  return rang === undefined ? null : Number(rang) + 1;
};

const remplacer = (traces: Trace[], champ: string, nouvelle: Trace | null) =>
  traces.some((t) => t.champ === champ)
    ? traces.flatMap((t) => (t.champ !== champ ? [t] : nouvelle ? [nouvelle] : []))
    : nouvelle
      ? [...traces, nouvelle]
      : traces;

const plusProche = (traces: Trace[], chemin: string) =>
  traces.filter((t) => sous(chemin, t.champ)).sort((a, b) => b.champ.length - a.champ.length)[0];

function suivreProvenance(traces: Trace[], champ: string, etaitVide: boolean, devientVide: boolean): Trace[] {
  if (etaitVide === devientVide) return traces;
  const propre = traces.find((t) => t.champ === champ);
  if (!propre && traces.some((t) => t.nouvelle && t.statut === "ajoute" && sous(champ, t.champ))) return traces;
  if (devientVide) {
    if (propre?.nouvelle && /\.\d+$/.test(champ)) return traces;
    return remplacer(traces, champ, { champ, statut: "absent", auteur: null, source: null, avant: propre ?? null });
  }
  if (propre?.nouvelle) return traces;
  if (propre?.avant !== undefined) return remplacer(traces, champ, propre.avant);
  return remplacer(traces, champ, { champ, statut: "ajoute", auteur: null, source: null, nouvelle: true });
}

// Une valeur vide redevient « absente » dans les champs qui l'acceptent.
const accepteVide = (chemin: string) => !/^(motif$|solution\.)|\.(nom|lieu|valeur)$/.test(chemin);

export function saisir(b: Brouillon, chemin: CheminTexte, texte: string): Brouillon {
  const avant = lireTexte(b.contenu, chemin);
  let contenu = ecrire(b.contenu, chemin, texte === "" && accepteVide(chemin) ? null : texte);
  const rang = rangHypothese(chemin);
  if (rang !== null) contenu = surPoids(contenu, (poids) => poids.map((p, i) => (i === rang ? { ...p, hypothese: texte } : p)));
  return { ...b, contenu, provenance: suivreProvenance(b.provenance, chemin, estVide(avant), estVide(texte)) };
}

export const lignes = (contenu: ContenuCas, liste: CheminListe) => lire(contenu, liste) as unknown[];

export function ajouterLigne(b: Brouillon, liste: CheminListe): Brouillon {
  const rang = lignes(b.contenu, liste).length;
  let contenu = ecrire(b.contenu, liste, [...lignes(b.contenu, liste), definition(liste).vierge()]);
  if (liste === "solution.differentiels") contenu = surPoids(contenu, (poids) => [...poids, { hypothese: "", valeur: 0 }]);
  if (liste === "solution.indices_cles")
    contenu = ecrire(contenu, `${liste}.${rang}.poids`, hypotheses(contenu).map((hypothese) => ({ hypothese, valeur: 0 })));
  const trace: Trace = { champ: `${liste}.${rang}`, statut: "ajoute", auteur: null, source: null, nouvelle: true };
  return { ...b, contenu, provenance: remplacer(b.provenance, trace.champ, trace) };
}

export function retirerLigne(b: Brouillon, liste: CheminListe, rang: number): Brouillon {
  let contenu = ecrire(b.contenu, liste, lignes(b.contenu, liste).filter((_, i) => i !== rang));
  if (liste === "solution.differentiels") contenu = surPoids(contenu, (poids) => poids.filter((_, i) => i !== rang + 1));
  const decaler = (champ: string): string | null => {
    if (!champ.startsWith(`${liste}.`)) return champ;
    const [i, ...reste] = champ.slice(liste.length + 1).split(".");
    if (Number(i) === rang) return null;
    return Number(i) < rang ? champ : [liste, Number(i) - 1, ...reste].join(".");
  };
  const deplacer = (t: Trace): Trace[] => {
    const champ = decaler(t.champ);
    return champ === null ? [] : [{ ...t, champ, ...(t.avant && { avant: { ...t.avant, champ } }) }];
  };
  return { ...b, contenu, provenance: b.provenance.flatMap(deplacer) };
}

export const changerPoids = (b: Brouillon, indice: number, rang: number, valeur: number): Brouillon => ({
  ...b,
  contenu: ecrire(b.contenu, `solution.indices_cles.${indice}.poids.${rang}.valeur`, valeur),
});
export const changerPertinence = (b: Brouillon, rang: number, valeur: Pertinence): Brouillon => ({
  ...b,
  contenu: ecrire(b.contenu, `examens_complementaires.${rang}.pertinence`, valeur),
});
export const changerSource = (b: Brouillon, champ: string, source: string): Brouillon => ({
  ...b,
  provenance: b.provenance.map((t) => (t.champ === champ ? { ...t, source: source === "" ? null : source, nouvelle: true } : t)),
});

export function provenanceDe(b: Brouillon, chemin: string): Trace {
  const absente: Trace = { champ: chemin, statut: "absent", auteur: null, source: null };
  if (!HORS_CONTENU.includes(chemin) && estVide(lire(b.contenu, chemin))) return absente;
  const trace = plusProche(b.provenance.filter((t) => t.statut !== "absent"), chemin);
  return trace ?? { ...absente, statut: "present" };
}

export function verifier(b: Brouillon): Erreurs {
  const erreurs: Erreurs = {};
  if (estVide(b.contenu.motif)) erreurs.motif = "Le motif est obligatoire.";
  if (estVide(b.pathologie)) erreurs.pathologie = "La pathologie est obligatoire.";
  for (const liste of CHEMINS_LISTES)
    lignes(b.contenu, liste).forEach((ligne, i) => {
      const { colonnes } = definition(liste);
      const obligatoires = colonnes.filter((c) => c.requis);
      for (const { cle } of obligatoires) {
        const chemin = [liste, i, cle].filter((s) => s !== "").join(".");
        if (estVide(lire(b.contenu, chemin))) erreurs[chemin] = "À remplir, ou supprimez la ligne.";
      }
      if (obligatoires.length === 0 && estVide(ligne)) erreurs[`${liste}.${i}.${colonnes[0]?.cle}`] = "À remplir, ou supprimez la ligne.";
    });
  b.contenu.solution.sources.forEach(({ lien }, i) => {
    if (!estVide(lien) && !Source.shape.lien.safeParse(lien).success) erreurs[`solution.sources.${i}.lien`] = "Lien complet attendu, avec https://";
  });
  const noms = hypotheses(b.contenu).map((h) => h.trim().toLocaleLowerCase("fr"));
  noms.forEach((nom, i) => {
    if (i > 0 && nom && noms.indexOf(nom) < i) erreurs[`solution.differentiels.${i - 1}`] = "Cette hypothèse est déjà dans la liste.";
  });
  for (const t of b.provenance)
    if (t.nouvelle && t.statut === "ajoute" && !sansSource(t.champ) && estVide(t.source))
      erreurs[`${t.champ}#source`] = "Une information ajoutée exige une source médicale.";
  return erreurs;
}

// Un ajout vidé redevient absent ; un contenant rempli n'est plus déclaré absent.
export function versCorrection(b: Brouillon, version: number, commentaire: string): CorrectionCas {
  const { obstetricaux } = b.contenu.antecedents_medicaux;
  const contenu = estVide(obstetricaux) ? ecrire(b.contenu, "antecedents_medicaux.obstetricaux", null) : b.contenu;
  const provenance = b.provenance.flatMap(({ champ, statut, auteur, source }): Provenance[] => {
    if (HORS_CONTENU.includes(champ)) return [{ champ, statut, auteur, source }];
    if (estVide(lire(contenu, champ))) return [{ champ, statut: "absent", auteur: null, source: null }];
    return statut === "absent" ? [] : [{ champ, statut, auteur, source: source?.trim() || null }];
  });
  return {
    version,
    pathologie: b.pathologie.trim(),
    difficulte: b.difficulte,
    contenu,
    provenance,
    champs_suspects_traites: b.traites,
    commentaire: commentaire.trim() || null,
    ...(b.conduites_leurres !== null && { conduites_leurres: parLigne(b.conduites_leurres) }),
    ...(b.synonymes_diagnostic !== null && { synonymes_diagnostic: parLigne(b.synonymes_diagnostic) }),
  };
}

const ajouts = (b: Brouillon, racines: string[]) =>
  b.provenance
    .filter((t) => t.statut === "ajoute" && racines.some((r) => sous(t.champ, r)))
    .map((t) => `${t.champ}=${t.source ?? ""}`)
    .sort();
const egal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function sectionsModifiees(b: Brouillon, origine: Brouillon): Section[] {
  return ORDRE.filter((s) => {
    const { racines } = SECTIONS[s];
    const valeurs = (x: Brouillon) => racines.map((r) => (HORS_CONTENU.includes(r) ? x[r as "pathologie"] : lire(x.contenu, r)));
    return !egal(valeurs(b), valeurs(origine)) || !egal(ajouts(b, racines), ajouts(origine, racines));
  });
}
export const estModifie = (b: Brouillon, origine: Brouillon) => b.traites.length > 0 || sectionsModifiees(b, origine).length > 0;

const EXIGES = ["solution.diagnostic", "solution.explication", "solution.sources"];
export const sectionManquante = (b: Brouillon, section: Section) => {
  const racines = SECTIONS[section].racines.filter((r) => !HORS_CONTENU.includes(r));
  return racines.some((r) => EXIGES.includes(r) && estVide(lire(b.contenu, r))) || racines.every((r) => estVide(lire(b.contenu, r)));
};

// Raison affichée à côté d'une décision impossible ; le serveur refait le contrôle.
export function blocageValidation(cas: CasDetail, modifie: boolean): string | null {
  if (modifie) return "Enregistrez vos modifications avant de décider.";
  if (cas.statut === "valide") return "Ce cas est déjà validé.";
  const restants = cas.champs_suspects.filter((c) => !c.traite).length;
  if (restants > 0) return `Validation impossible : ${restants} ${restants > 1 ? "champs suspects" : "champ suspect"} à traiter.`;
  const { diagnostic, explication, sources } = cas.contenu.solution;
  const manques = [estVide(diagnostic) && "le diagnostic", estVide(explication) && "l’explication", sources.length === 0 && "une source"].filter(Boolean);
  return manques.length > 0 ? `Validation impossible : ajoutez ${manques.join(", ")}.` : null;
}
