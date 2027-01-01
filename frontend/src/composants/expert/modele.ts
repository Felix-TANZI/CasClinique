import { CorrectionCas, type CasDetail, type ContenuCas, type Provenance } from "@/contrats";
import { RUBRIQUES } from "@/lib/libelles";

// Règles de l'éditeur, sans React : chaque fonction rend un nouveau brouillon.
// Un champ est désigné par son chemin pointé, comme dans la provenance : « symptomes.0.nom ».

/** Poids d'un indice, rangés comme les hypothèses : diagnostic, puis différentiels. Renommer une hypothèse garde donc ses poids. */
export type LignePoids = { connus: (number | null)[]; autres: { hypothese: string; valeur: number }[] };
type Origine = { valeur: string; entrees: Provenance[] };

export type Brouillon = {
  version: number;
  pathologie: string;
  difficulte: CasDetail["difficulte"];
  contenu: ContenuCas;
  poids: LignePoids[];
  provenance: Provenance[];
  leurres?: string[];
  synonymes?: string[];
  traites: string[];
  origines: Record<string, Origine>; // Ce que valait chaque champ avant d'être modifié.
  retraits: string[];
};

const normaliser = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

export const estVide = (v: unknown): boolean =>
  v === null ||
  v === undefined ||
  (typeof v === "string" ? !v.trim() : Array.isArray(v) ? v.every(estVide) : typeof v === "object" && Object.values(v).every(estVide));

export const lire = (objet: unknown, chemin: string): unknown =>
  chemin.split(".").reduce<unknown>((o, cle) => (o as Record<string, unknown> | null | undefined)?.[cle], objet);

export function poser<T>(objet: T, chemin: string, valeur: unknown): T {
  const [cle, ...reste] = chemin.split(".");
  const copie = (Array.isArray(objet) ? [...objet] : { ...objet }) as Record<string, unknown>;
  copie[cle!] = reste.length ? poser(copie[cle!], reste.join("."), valeur) : valeur;
  return copie as T;
}

// --- Chemins ---------------------------------------------------------------

const ELEMENTS =
  /^(symptomes|traitements_en_cours|constantes|examen_physique|antecedents_medicaux\.(allergies|maladies|chirurgies)|mode_de_vie\.(voyages|activites_physiques|addictions))\.\d+/;

/** Partie du cas qui porte une seule provenance : un symptôme entier, mais chaque conduite à part. */
export function unite(chemin: string): string {
  if (/^examens_complementaires\.\d+\.pertinence$/.test(chemin)) return chemin;
  const trouve =
    ELEMENTS.exec(chemin) ??
    /^examens_complementaires\.\d+/.exec(chemin) ??
    /^solution\.(differentiels|signes_gravite|aides|sources)/.exec(chemin) ??
    /^antecedents_medicaux\.obstetricaux/.exec(chemin);
  return trouve ? trouve[0] : chemin;
}

// Textes que le contrat refuse à null ; tous les autres deviennent null quand on les vide.
const OBLIGATOIRES =
  /^motif$|\.(nom|lieu|libelle)$|^constantes\.\d+\.valeur$|^solution\.(diagnostic|explication)$|^solution\.(differentiels|signes_gravite|conduite_a_tenir|aides)\.\d+$|^solution\.sources\.\d+\.\w+$/;
// Ceux qui restent nécessaires dans un élément de liste, même avant la validation.
const A_REMPLIR = /\.(nom|lieu|libelle)$|^constantes\.\d+\.valeur$|^solution\.sources\.\d+\.\w+$/;

const SEGMENTS: Record<string, string> = {
  ...RUBRIQUES,
  traitements_en_cours: "Traitement en cours",
  age: "âge",
  sexe: "sexe",
  etat_civil: "état civil",
  profession: "profession",
  nombre_enfants: "nombre d’enfants",
  groupe_sanguin: "groupe sanguin",
  allergies: "allergies",
  maladies: "maladies",
  chirurgies: "chirurgies",
  obstetricaux: "obstétrique",
  nombre_grossesses: "nombre de grossesses",
  qualite_eau: "qualité de l’eau",
  moustiquaire: "moustiquaire",
  animal_compagnie: "animal de compagnie",
  voyages: "voyages",
  activites_physiques: "activité physique",
  addictions: "addictions",
  pathologie: "Pathologie",
  difficulte: "Difficulté",
  solution: "Solution",
  diagnostic: "diagnostic retenu",
  differentiels: "diagnostics différentiels",
  indices_cles: "indices clés",
  signes_gravite: "signes de gravité",
  conduite_a_tenir: "conduite à tenir",
  explication: "explication",
  sources: "sources",
  aides: "aides",
  libelle: "libellé",
  poids: "poids",
  pertinence: "pertinence",
  debut: "début",
  frequence: "fréquence",
  duree: "durée",
  evolution: "évolution",
  activite_declenchante: "activité déclenchante",
  degre: "degré",
  declencheur: "déclencheur",
  periode: "période",
  traitement_duree: "durée du traitement",
  traitement_posologie: "posologie",
  mode_transmission: "mode de prise",
  efficacite: "efficacité",
  resultat: "résultat",
  unite: "unité",
  annee: "année",
  conduites_leurres: "Conduites proposées à tort",
  synonymes_diagnostic: "Synonymes du diagnostic",
};
export const libelleChamp = (chemin: string) =>
  chemin
    .split(".")
    .map((s) => (/^\d+$/.test(s) ? `n° ${Number(s) + 1}` : (SEGMENTS[s] ?? s.replaceAll("_", " "))))
    .join(", ");

export type Volet = "dossier" | "examens" | "solution" | "pedagogie";
export function voletDe(chemin: string): Volet {
  if (/^(constantes|examen_physique|examens_complementaires)/.test(chemin)) return "examens";
  if (/^solution\.aides|^(conduites_leurres|synonymes_diagnostic|difficulte|pathologie)/.test(chemin)) return "pedagogie";
  return chemin.startsWith("solution") ? "solution" : "dossier";
}

// --- Brouillon -------------------------------------------------------------

const hypotheses = (c: ContenuCas) => [c.solution.diagnostic, ...c.solution.differentiels];

export function ouvrir(cas: CasDetail): Brouillon {
  const noms = hypotheses(cas.contenu).map(normaliser);
  return {
    version: cas.version,
    pathologie: cas.pathologie,
    difficulte: cas.difficulte,
    contenu: cas.contenu,
    poids: cas.contenu.solution.indices_cles.map(({ poids }) => {
      const connus: (number | null)[] = noms.map(() => null);
      const autres: LignePoids["autres"] = [];
      for (const p of poids) {
        const rang = noms.indexOf(normaliser(p.hypothese));
        if (rang >= 0 && connus[rang] === null) connus[rang] = p.valeur;
        else autres.push(p);
      }
      return { connus, autres };
    }),
    provenance: cas.provenance,
    leurres: cas.conduites_leurres,
    synonymes: cas.synonymes_diagnostic,
    traites: [],
    origines: {},
    retraits: [],
  };
}

const dans = (champ: string, u: string) => champ === u || champ.startsWith(`${u}.`);
const signature = (v: unknown) => (estVide(v) ? "" : JSON.stringify(v));

export const provenanceDe = (b: Brouillon, u: string) => b.provenance.find((p) => p.champ === u);

/** Note qu'un champ a changé. Revenu à sa valeur de départ, il retrouve sa provenance de départ. */
function marquer(b: Brouillon, u: string, avant: unknown, apres: unknown): Brouillon {
  const origine = b.origines[u] ?? { valeur: signature(avant), entrees: b.provenance.filter((p) => dans(p.champ, u)) };
  const origines = { ...b.origines, [u]: origine };
  const autres = b.provenance.filter((p) => !dans(p.champ, u));
  if (signature(apres) === origine.valeur) {
    delete origines[u];
    return { ...b, origines, provenance: [...autres, ...origine.entrees] };
  }
  const ancienne = provenanceDe(b, u);
  const details = b.provenance.filter(
    (p) => p.champ !== u && dans(p.champ, u) && !(p.statut === "absent" && !estVide(lire(b.contenu, p.champ))),
  );
  const vide = estVide(apres);
  const entree: Provenance = {
    champ: u,
    statut: vide ? "absent" : "ajoute",
    auteur: null, // Signé par le serveur.
    source: !vide && ancienne?.statut === "ajoute" ? ancienne.source : null,
  };
  return { ...b, origines, provenance: [...autres, ...details, entree] };
}

export function modifier(b: Brouillon, chemin: string, saisie: unknown): Brouillon {
  const valeur = saisie === "" && !OBLIGATOIRES.test(chemin) ? null : saisie;
  const u = unite(chemin);
  let contenu = b.contenu;
  if (u === "antecedents_medicaux.obstetricaux" && !contenu.antecedents_medicaux.obstetricaux)
    contenu = poser(contenu, u, { nombre_grossesses: null, date: null });
  contenu = poser(contenu, chemin, valeur);
  return marquer({ ...b, contenu }, u, lire(b.contenu, u), lire(contenu, u));
}

export function modifierEntete(b: Brouillon, champ: "pathologie" | "difficulte", valeur: string | number): Brouillon {
  return marquer({ ...b, [champ]: valeur }, champ, b[champ], valeur);
}

export function peser(b: Brouillon, indice: number, hypothese: number, valeur: number): Brouillon {
  const avant = b.poids[indice]!;
  const connus = avant.connus.map((v, k) => (k === hypothese ? valeur : v));
  const poids = b.poids.map((l, i) => (i === indice ? { ...l, connus } : l));
  return marquer({ ...b, poids }, `solution.indices_cles.${indice}.poids`, avant.connus, connus);
}

export function indiquerSource(b: Brouillon, u: string, source: string): Brouillon {
  const ancienne = provenanceDe(b, u);
  const entree: Provenance = { champ: u, statut: "ajoute", auteur: null, source: source || null };
  return { ...b, provenance: ancienne ? b.provenance.map((p) => (p === ancienne ? entree : p)) : [...b.provenance, entree] };
}

/** Une liste dont la provenance se note d'un bloc, comme les diagnostics différentiels. */
const enBloc = (liste: string) => unite(`${liste}.0`) === liste;

function suivreListe(b: Brouillon, liste: string): Brouillon {
  const vide = (lire(b.contenu, liste) as unknown[]).length === 0;
  const parent = provenanceDe(b, liste);
  if (!parent || (parent.statut === "absent") === vide) return b;
  const entree: Provenance = { champ: liste, statut: vide ? "absent" : "ajoute", auteur: null, source: null };
  return { ...b, provenance: b.provenance.map((p) => (p === parent ? entree : p)) };
}

export function ajouter(b: Brouillon, liste: string, element: unknown): Brouillon {
  const avant = lire(b.contenu, liste) as unknown[];
  const n = avant.length;
  const apres = [...avant, element];
  let suite: Brouillon = { ...b, contenu: poser(b.contenu, liste, apres) };
  if (liste === "solution.differentiels") suite.poids = b.poids.map((l) => ({ ...l, connus: [...l.connus, null] }));
  if (enBloc(liste)) return marquer(suite, liste, avant, apres);
  let unites = [`${liste}.${n}`];
  if (liste === "solution.indices_cles") {
    suite.poids = [...b.poids, { connus: hypotheses(b.contenu).map(() => null), autres: [] }];
    unites = [`${liste}.${n}.libelle`, `${liste}.${n}.poids`];
  }
  if (liste === "examens_complementaires") unites.push(`${liste}.${n}.pertinence`);
  const nouvelles = unites.map((champ): Provenance => ({ champ, statut: "ajoute", auteur: null, source: null }));
  // « nouveau » n'est la signature d'aucune valeur : un ajout ne redevient jamais « inchangé ».
  const origines = { ...b.origines, ...Object.fromEntries(unites.map((u) => [u, { valeur: "nouveau", entrees: [] }])) };
  suite = { ...suite, origines, provenance: [...suite.provenance, ...nouvelles] };
  return suivreListe(suite, liste);
}

/** Chemin après le retrait de l'élément `i` : null s'il en faisait partie, décalé s'il venait après. */
function decaler(champ: string, liste: string, i: number): string | null {
  if (!champ.startsWith(`${liste}.`)) return champ;
  const [rang, ...reste] = champ.slice(liste.length + 1).split(".");
  const n = Number(rang);
  if (n === i) return null;
  return n > i ? [liste, n - 1, ...reste].join(".") : champ;
}

export function retirer(b: Brouillon, liste: string, i: number): Brouillon {
  const avant = lire(b.contenu, liste) as unknown[];
  const apres = avant.filter((_, k) => k !== i);
  const suite: Brouillon = { ...b, contenu: poser(b.contenu, liste, apres) };
  if (liste === "solution.differentiels")
    suite.poids = b.poids.map((l) => ({ ...l, connus: l.connus.filter((_, k) => k !== i + 1) }));
  if (liste === "solution.indices_cles") suite.poids = b.poids.filter((_, k) => k !== i);
  if (enBloc(liste)) return marquer(suite, liste, avant, apres);
  const element = avant[i] as string | Record<string, string | null>;
  const nom = typeof element === "string" ? element : (element.nom ?? element.libelle ?? element.lieu ?? element.declencheur ?? element.manifestation);
  const decalees = (entrees: Provenance[]) =>
    entrees.flatMap((p) => {
      const champ = decaler(p.champ, liste, i);
      return champ === null ? [] : [{ ...p, champ }];
    });
  const origines: Brouillon["origines"] = {};
  for (const [champ, o] of Object.entries(b.origines)) {
    const nouveau = decaler(champ, liste, i);
    if (nouveau !== null) origines[nouveau] = { ...o, entrees: decalees(o.entrees) };
  }
  return suivreListe(
    {
      ...suite,
      origines,
      provenance: decalees(b.provenance),
      retraits: nom ? [...b.retraits, `${libelleChamp(liste)} : ${nom}`] : b.retraits,
    },
    liste,
  );
}

export function idLibre(existants: { id: string }[], code: string, genre: "examen" | "indice") {
  const pris = new Set(existants.map((e) => e.id));
  let n = existants.length + 1;
  while (pris.has(`${code.toLowerCase()}-${genre}-${n}`)) n++;
  return `${code.toLowerCase()}-${genre}-${n}`;
}

// --- Envoi -----------------------------------------------------------------

function nettoyer(valeur: unknown, chemin: string): unknown {
  if (typeof valeur === "string") return valeur.trim() || (OBLIGATOIRES.test(chemin) ? "" : null);
  if (Array.isArray(valeur)) return valeur.map((v, i) => nettoyer(v, `${chemin}.${i}`));
  if (valeur === null || typeof valeur !== "object") return valeur;
  return Object.fromEntries(Object.entries(valeur).map(([c, v]) => [c, nettoyer(v, chemin ? `${chemin}.${c}` : c)]));
}
const lignes = (liste: string[] | undefined) => liste?.map((t) => t.trim()).filter(Boolean);

export function composer(b: Brouillon, commentaire = ""): CorrectionCas {
  let propre = b;
  for (const liste of ["solution.differentiels", "solution.signes_gravite", "solution.conduite_a_tenir"])
    for (let i = (lire(propre.contenu, liste) as string[]).length - 1; i >= 0; i--)
      if (estVide(lire(propre.contenu, `${liste}.${i}`))) propre = retirer(propre, liste, i);
  const contenu = nettoyer(propre.contenu, "") as ContenuCas;
  const noms = hypotheses(contenu);
  contenu.solution.indices_cles = contenu.solution.indices_cles.map((indice, i) => {
    const { connus, autres } = propre.poids[i]!;
    const poids = connus.flatMap((valeur, k) => (valeur === null || !noms[k] ? [] : [{ hypothese: noms[k], valeur }]));
    return { ...indice, poids: [...poids, ...autres] };
  });
  if (estVide(contenu.antecedents_medicaux.obstetricaux)) contenu.antecedents_medicaux.obstetricaux = null;
  return {
    version: b.version,
    pathologie: b.pathologie.trim(),
    difficulte: b.difficulte,
    contenu,
    provenance: propre.provenance.map((p) => ({ ...p, source: p.source?.trim() || null })),
    champs_suspects_traites: b.traites,
    commentaire: commentaire.trim() || null,
    ...(b.leurres && { conduites_leurres: lignes(b.leurres) }),
    ...(b.synonymes && { synonymes_diagnostic: lignes(b.synonymes) }),
  };
}

const empreinte = (b: Brouillon) => {
  const c = composer(b);
  return JSON.stringify({ ...c, version: 0, provenance: c.provenance.toSorted((x, y) => (x.champ < y.champ ? -1 : 1)) });
};
export const estModifie = (depart: Brouillon, b: Brouillon) => depart !== b && empreinte(depart) !== empreinte(b);

/** Ce que l'expert a saisi, en clair, pour pouvoir le reprendre après un rechargement. */
export function resumerSaisie(depart: Brouillon, b: Brouillon): { champ: string; valeur: string }[] {
  const texte = (v: unknown): string =>
    estVide(v) ? "" : Array.isArray(v) ? v.map(texte).filter(Boolean).join(" ; ") : typeof v === "object" ? texte(Object.entries(v!).flatMap(([c, x]) => (c === "id" ? [] : [x]))) : String(v);
  const valeurDe = (u: string) => {
    if (u === "pathologie" || u === "difficulte") return texte(b[u]);
    const poids = /^solution\.indices_cles\.(\d+)\.poids$/.exec(u);
    return poids ? texte(composer(b).contenu.solution.indices_cles[Number(poids[1])]?.poids.map((p) => `${p.hypothese} ${p.valeur}`)) : texte(lire(b.contenu, u));
  };
  const listes = (["leurres", "synonymes"] as const).filter((l) => JSON.stringify(depart[l]) !== JSON.stringify(b[l]));
  return [
    ...Object.keys(b.origines).map((u) => {
      const source = provenanceDe(b, u)?.source;
      return { champ: libelleChamp(u), valeur: (valeurDe(u) || "(vidé)") + (source ? ` [source : ${source}]` : "") };
    }),
    ...listes.map((l) => ({ champ: libelleChamp(l === "leurres" ? "conduites_leurres" : "synonymes_diagnostic"), valeur: texte(b[l]) || "(vidé)" })),
    ...b.retraits.map((r) => ({ champ: "Retiré", valeur: r })),
  ];
}

export const sansSource = (b: Brouillon) =>
  Object.keys(b.origines).filter((u) => {
    const p = provenanceDe(b, u);
    return p?.statut === "ajoute" && !p.source?.trim();
  });

export type Defaut = { champ: string; message: string };
export function controler(correction: CorrectionCas): Defaut[] {
  const defauts: Defaut[] = [];
  const parcourir = (valeur: unknown, chemin: string) => {
    if (typeof valeur === "string") {
      if (!valeur && A_REMPLIR.test(chemin)) defauts.push({ champ: chemin, message: "À remplir, ou retirez l’élément." });
    } else if (valeur && typeof valeur === "object")
      for (const [c, v] of Object.entries(valeur)) parcourir(v, chemin ? `${chemin}.${c}` : c);
  };
  parcourir(correction.contenu, "");
  const { solution } = correction.contenu;
  const vus = new Set([normaliser(solution.diagnostic)]);
  solution.differentiels.forEach((nom, i) => {
    if (vus.has(normaliser(nom))) defauts.push({ champ: `solution.differentiels.${i}`, message: "Cette hypothèse est déjà citée." });
    vus.add(normaliser(nom));
  });
  if (correction.pathologie.length > 120) defauts.push({ champ: "pathologie", message: "120 caractères au maximum." });
  const lu = CorrectionCas.safeParse(correction);
  for (const { path } of lu.error?.issues ?? []) {
    const champ = path.join(".").replace(/^contenu\./, "");
    if (defauts.some((d) => d.champ === champ)) continue;
    const message = champ.endsWith(".lien")
      ? "Le lien doit commencer par http:// ou https://."
      : champ === "pathologie" || champ === "motif"
        ? "Ce champ est obligatoire."
        : "Saisie trop courte, trop longue ou mal formée.";
    defauts.push({ champ, message });
  }
  return defauts;
}
