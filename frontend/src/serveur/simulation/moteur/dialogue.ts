import type { Decouverte, MessageDialogue, Rubrique, Symptome } from "@/contrats";
import type { CasSimule } from "../types";
import { CONSTANTES, demandeDiagnostic, DOMAINES, enrichir, MALADIES_CONNUES, SYMPTOMES_CONNUS } from "./lexique";
import { motsCommuns, NON_DISPONIBLE, normaliser } from "./texte";

export type ReponseDialogue = {
  message: Omit<MessageDialogue, "id">;
  decouvertes: Decouverte[];
  constantes: boolean; // Vrai si des constantes ont été lues.
  examens_physiques: number[]; // Rangs des éléments examinés.
};

type Fragment = { texte: string; decouvertes: Decouverte[]; auteur?: "tuteur"; rangs?: number[]; constantes?: boolean };
type Champ<T> = { cle: keyof T & string; libelle: string; motif: RegExp };
type Domaine = keyof typeof DOMAINES;

const CHAMPS_SYMPTOME: Champ<Symptome>[] = [
  { cle: "localisation", libelle: "localisation", motif: /\b(ou (avez vous|a t|est|se|ressent|exactement|ca|cela)|localis|quel endroit|irradi|quelle partie|situe)/ },
  { cle: "debut", libelle: "début", motif: /\b(depuis (quand|combien)|quand (est ce|ont|a|avez|cela|ca)|debut|commence|apparu)/ },
  { cle: "frequence", libelle: "fréquence", motif: /\b(frequence|combien de fois|souvent|regulier|continue?s?\b|permanent|par acces|intermittent)/ },
  { cle: "duree", libelle: "durée", motif: /\b(combien de temps|duree?s?\b|durent)/ },
  { cle: "evolution", libelle: "évolution", motif: /\b(evolu|aggrav|amelior|empir|mieux\b|pire\b|change|soulag|calme|repos\b)/ },
  { cle: "activite_declenchante", libelle: "facteur déclenchant", motif: /\b(declench|effort|en faisant|provoqu|circonstance|quand vous|repos\b|repas\b|quelle activite)/ },
  { cle: "degre", libelle: "intensité", motif: /\b(intens|degre|sever|echelle|sur 10|forte?s?\b|supportable|grave\b)/ },
];
const CHAMPS_DUREE = [
  { cle: "frequence" as const, libelle: "fréquence", motif: /\b(frequence|combien|souvent)/ },
  { cle: "duree" as const, libelle: "durée", motif: /\b(combien de temps|duree|depuis)/ },
];
const CHAMPS_MALADIE = [
  { cle: "periode" as const, libelle: "période", motif: /\b(quand|periode|depuis)/ },
  { cle: "observation" as const, libelle: "observation", motif: /\bobservation/ },
  { cle: "traitement" as const, libelle: "traitement", motif: /\btraitee?s?\b/ },
  { cle: "traitement_duree" as const, libelle: "durée du traitement", motif: /\bduree du traitement/ },
  { cle: "traitement_posologie" as const, libelle: "posologie", motif: /\bposologie/ },
];
const CHAMPS_TRAITEMENT = [
  { cle: "mode_transmission" as const, libelle: "voie", motif: /\b(voie|mode|comment (le |les )?prenez)/ },
  { cle: "debut" as const, libelle: "début", motif: /\b(depuis|quand|debut|commence)/ },
  { cle: "observation" as const, libelle: "observation", motif: /\bobservation/ },
  { cle: "efficacite" as const, libelle: "efficacité", motif: /\b(efficac|soulag|marche|aide)/ },
];

const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);
const phrase = (texte: string) => (/[.!?]$/.test(texte) ? texte : `${texte}.`);

function trouvee(id: string, rubrique: Rubrique, libelle: string, valeur: string): Decouverte {
  return { id, rubrique, libelle, valeur, disponible: true };
}

function absente(rubrique: Rubrique, libelle: string, id = `${rubrique}-${normaliser(libelle).replace(/ /g, "-")}`): Fragment {
  return {
    texte: `${NON_DISPONIBLE} : ${libelle.toLowerCase()}, information absente du dossier.`,
    decouvertes: [{ id, rubrique, libelle, valeur: NON_DISPONIBLE, disponible: false }],
  };
}

function simple(rubrique: Rubrique, champ: string, libelle: string, valeur: string | null, dire = `${libelle} : `): Fragment {
  const id = `${rubrique}-${champ}`;
  return valeur?.trim()
    ? { texte: phrase(dire + valeur), decouvertes: [trouvee(id, rubrique, libelle, valeur)] }
    : absente(rubrique, libelle, id);
}

/** Restitue une liste ; un sous-champ demandé et vide partout est signalé absent. */
function liste<T extends { nom: string }>(
  question: string,
  rubrique: Rubrique,
  cle: string,
  libelle: string,
  elements: readonly T[],
  champs: readonly Champ<T>[],
): Fragment[] {
  if (elements.length === 0) return [absente(rubrique, libelle, `${rubrique}-${cle}`)];
  const lignes = elements.map((element, i) => {
    const details = champs
      .filter((c) => element[c.cle])
      .map((c) => (c.cle === "observation" ? String(element[c.cle]) : `${c.libelle} : ${String(element[c.cle])}`));
    const valeur = element.nom + (details.length ? ` (${details.join(" ; ")})` : "");
    return trouvee(`${rubrique}-${cle}-${i}`, rubrique, libelle, valeur);
  });
  const manques = champs
    .filter((c) => c.motif.test(question) && elements.every((e) => !e[c.cle]))
    .map((c) => absente(rubrique, `${libelle}, ${c.libelle}`, `${rubrique}-${cle}-${c.cle}`));
  return [{ texte: phrase(`${libelle} : ${lignes.map((l) => l.valeur).join(" ; ")}`), decouvertes: lignes }, ...manques];
}

export function lireConstantes(cas: CasSimule, filtre?: RegExp): Decouverte[] {
  return cas.contenu.constantes.flatMap(({ nom, valeur, unite }, i) =>
    filtre && !filtre.test(normaliser(nom))
      ? []
      : [trouvee(`constantes-${i}`, "constantes", nom, unite ? `${valeur} ${unite}` : valeur)],
  );
}

export function lireExamenPhysique(cas: CasSimule, rang: number): Decouverte {
  const element = cas.contenu.examen_physique[rang];
  return {
    id: `examen_physique-${rang}`,
    rubrique: "examen_physique",
    libelle: element?.nom ?? "Examen physique",
    valeur: element?.resultat ?? NON_DISPONIBLE,
    disponible: !!element?.resultat,
  };
}

function constantesDemandees(cas: CasSimule, q: string) {
  const relevees = cas.contenu.constantes.map((c) => normaliser(c.nom));
  return CONSTANTES.filter((c) => c.question.test(q) && (!c.facultative || relevees.some((nom) => c.nom.test(nom))));
}

function fragmentConstantes(cas: CasSimule, q: string): Fragment[] {
  const precises = constantesDemandees(cas, q);
  if (precises.length === 0) {
    const toutes = lireConstantes(cas);
    if (toutes.length === 0) return [absente("constantes", "Constantes", "constantes")];
    return [{ texte: phrase(`Constantes : ${toutes.map((d) => `${d.libelle} ${d.valeur}`).join(" ; ")}`), decouvertes: toutes, auteur: "tuteur", constantes: true }];
  }
  return precises.map(({ nom, libelle }) => {
    const lues = lireConstantes(cas, nom);
    if (lues.length === 0) return absente("constantes", libelle);
    return { texte: phrase(lues.map((d) => `${d.libelle} : ${d.valeur}`).join(" ; ")), decouvertes: lues, auteur: "tuteur", constantes: true };
  });
}

function examensNommes(cas: CasSimule, question: string): Fragment[] {
  return cas.contenu.examen_physique.flatMap(({ nom }, rang): Fragment[] => {
    if (motsCommuns(question, nom) === 0) return [];
    const d = lireExamenPhysique(cas, rang);
    const texte = d.disponible ? `${d.libelle} : ${d.valeur}` : `${NON_DISPONIBLE} : ${d.libelle.toLowerCase()}, résultat absent du dossier`;
    return [{ texte: phrase(texte), decouvertes: [d], auteur: "tuteur", rangs: [rang] }];
  });
}

function maladies(cas: CasSimule, q: string): Fragment[] {
  const { maladies: toutes } = cas.contenu.antecedents_medicaux;
  const nommee = MALADIES_CONNUES.exec(q);
  if (!nommee) return liste(q, "antecedents_medicaux", "maladies", "Maladies", toutes, CHAMPS_MALADIE);
  const rangs = toutes.flatMap((m, i) => (motsCommuns(enrichir(q), `${m.nom} ${m.observation ?? ""}`) > 0 || /\baucun antecedent/.test(normaliser(m.nom)) ? [i] : []));
  if (rangs.length === 0) {
    return [{ texte: `${NON_DISPONIBLE} : le dossier ne dit rien de cette maladie.`, decouvertes: [] }];
  }
  return liste(q, "antecedents_medicaux", "maladies", "Maladies", toutes, CHAMPS_MALADIE).slice(0, 1).map((f) => {
    const decouvertes = f.decouvertes.filter((_, i) => rangs.includes(i));
    return { texte: phrase(`Dans mes antécédents : ${decouvertes.map((d) => d.valeur).join(" ; ")}`), decouvertes };
  });
}

function medicaux(cas: CasSimule, q: string, domaines: ReadonlySet<Domaine>): Fragment[] {
  const { allergies, chirurgies, obstetricaux } = cas.contenu.antecedents_medicaux;
  const general = /\bantecedents?\b/.test(q) && !(["allergies", "chirurgies", "obstetricaux", "famille"] as const).some((d) => domaines.has(d));
  const sortie: Fragment[] = [];
  if (domaines.has("maladies") && !(domaines.has("allergies") || domaines.has("chirurgies") || domaines.has("obstetricaux"))) sortie.push(...maladies(cas, q));
  if (domaines.has("allergies") || (general && allergies.length)) {
    const elements = allergies.map((a) => ({ nom: a.declencheur ?? "Déclencheur non renseigné", manifestation: a.manifestation }));
    sortie.push(...liste(q, "antecedents_medicaux", "allergies", "Allergies", elements, [
      { cle: "manifestation", libelle: "manifestation", motif: /\b(manifest|reaction)/ },
    ]));
  }
  if (domaines.has("chirurgies") || (general && chirurgies.length)) {
    sortie.push(...liste(q, "antecedents_medicaux", "chirurgies", "Chirurgies", chirurgies, [
      { cle: "date", libelle: "date", motif: /\b(quand|date)/ },
    ]));
  }
  if (domaines.has("obstetricaux") || (general && obstetricaux)) {
    sortie.push(simple("antecedents_medicaux", "grossesses", "Nombre de grossesses", obstetricaux?.nombre_grossesses ?? null));
    if (obstetricaux?.date) sortie.push(simple("antecedents_medicaux", "grossesse-date", "Date de la grossesse", obstetricaux.date));
  }
  return sortie;
}

function vie(cas: CasSimule, q: string, domaines: ReadonlySet<Domaine>): Fragment[] {
  const m = cas.contenu.mode_de_vie;
  const eau = () => simple("mode_de_vie", "eau", "Eau de boisson", m.qualite_eau);
  const moustiquaire = () => simple("mode_de_vie", "moustiquaire", "Moustiquaire", m.moustiquaire);
  const animal = () => simple("mode_de_vie", "animal", "Animal de compagnie", m.animal_compagnie);
  const voyages = () => liste(q, "mode_de_vie", "voyages", "Voyages", m.voyages.map((v) => ({ ...v, nom: v.lieu })), CHAMPS_DUREE);
  const sport = () => liste(q, "mode_de_vie", "activites", "Activité physique", m.activites_physiques, CHAMPS_DUREE.slice(0, 1) as Champ<{ nom: string; frequence: string | null }>[]);
  // Demander l'alcool ne doit pas faire répondre sur le tabac.
  const substance = [/\balcool/, /\b(tabac|fum|cigar)/].filter((motif) => motif.test(q));
  const consommees = m.addictions.filter((a) => substance.length === 0 || substance.some((motif) => motif.test(normaliser(a.nom))));
  const nomSubstance = substance.length === 1 ? (/alcool/.test(q) ? "Alcool" : "Tabac") : "Tabac, alcool, autres";
  const addictions = () => liste(q, "mode_de_vie", `addictions-${normaliser(nomSubstance).split(" ")[0]}`, nomSubstance, consommees, CHAMPS_DUREE);
  const tous: [Domaine, () => Fragment | Fragment[]][] = [
    ["eau", eau],
    ["moustiquaire", moustiquaire],
    ["animal", animal],
    ["voyages", voyages],
    ["sport", sport],
    ["addictions", addictions],
  ];
  const precis = tous.filter(([d]) => domaines.has(d)).flatMap(([, lire]) => lire());
  if (precis.length > 0 || !domaines.has("mode_de_vie")) return precis;
  const connus = tous.flatMap(([, lire]) => lire()).filter((f) => f.decouvertes.some((d) => d.disponible));
  return connus.length > 0 ? connus : [absente("mode_de_vie", "Mode de vie")];
}

function identite(cas: CasSimule, domaines: ReadonlySet<Domaine>): Fragment[] {
  const p = cas.contenu.donnees_personnelles;
  const champs: [Domaine, string, string, string | null, string?][] = [
    ["age", "age", "Âge", p.age],
    ["sexe", "sexe", "Sexe", p.sexe],
    ["etat_civil", "etat-civil", "État civil", p.etat_civil],
    ["profession", "profession", "Profession", p.profession],
    ["enfants", "enfants", "Nombre d'enfants", p.nombre_enfants],
    ["groupe_sanguin", "groupe-sanguin", "Groupe sanguin", p.groupe_sanguin],
  ];
  const lire = ([, champ, libelle, valeur]: (typeof champs)[number]) => simple("donnees_personnelles", champ, libelle, valeur);
  const precis = champs.filter(([d]) => domaines.has(d)).map(lire);
  if (precis.length > 0 || !domaines.has("identite")) return precis;
  const connus = champs.filter(([, , , valeur]) => valeur).map(lire);
  return connus.length > 0 ? connus : [absente("donnees_personnelles", "Données personnelles")];
}

const rienSurCeSigne = (): Fragment => ({ texte: `${NON_DISPONIBLE} : le dossier ne dit rien de ce signe.`, decouvertes: [] });

function symptomes(cas: CasSimule, q: string, question: string): Fragment[] {
  const tous = cas.contenu.symptomes;
  const scores = tous.map((s) => motsCommuns(question, s.nom));
  const meilleur = Math.max(0, ...scores);
  const nommes = tous.flatMap((s, i) => (meilleur > 0 && scores[i] === meilleur ? [{ s, i }] : []));
  const champs = CHAMPS_SYMPTOME.filter((c) => c.motif.test(q));
  if (nommes.length === 0) {
    if (SYMPTOMES_CONNUS.test(q) && !/\bou (avez vous|a t il|a t elle) mal/.test(q)) return [rienSurCeSigne()];
    const examines = examensNommes(cas, question);
    if (examines.length > 0) return examines;
  }
  const general = /\b(symptome|ressent|plainte|signes?\b|autre chose|vous sentez|se sent|que se passe|decrivez|racontez|mal\b)/.test(q);
  if (nommes.length === 0 && champs.length === 0 && !general) return [];
  if (tous.length === 0) return [absente("symptomes", "Symptômes", "symptomes")];

  const cibles = nommes.length > 0 ? nommes : tous.map((s, i) => ({ s, i }));
  if (champs.length === 0) {
    const noms = cibles.map(({ s, i }) => trouvee(`symptomes-${i}`, "symptomes", s.nom, "Signalé"));
    const debut = nommes.length > 0 ? "Voici ce que je peux en dire : " : "J'ai remarqué ceci : ";
    return [{ texte: phrase(debut + cibles.map(({ s }) => s.nom.toLowerCase()).join(" ; ")), decouvertes: noms }];
  }
  return champs.map((champ): Fragment => {
    const connus = cibles.filter(({ s }) => s[champ.cle]);
    if (connus.length === 0) {
      return absente("symptomes", majuscule(champ.libelle), `symptomes-${nommes[0]?.i ?? "tous"}-${champ.cle}`);
    }
    return {
      texte: phrase(`${majuscule(champ.libelle)} : ${connus.map(({ s }) => `${s.nom.toLowerCase()}, ${s[champ.cle]}`).join(" ; ")}`),
      decouvertes: connus.map(({ s, i }) =>
        trouvee(`symptomes-${i}-${champ.cle}`, "symptomes", `${s.nom}, ${champ.libelle}`, String(s[champ.cle])),
      ),
    };
  });
}

function domainesDe(q: string): Set<Domaine> {
  const trouves = new Set((Object.keys(DOMAINES) as Domaine[]).filter((d) => DOMAINES[d].test(q)));
  if (trouves.has("etat_civil")) trouves.delete("famille");
  if (trouves.has("famille")) for (const d of ["maladies", "allergies", "enfants"] as const) trouves.delete(d);
  // « Tension artérielle » est une constante, « hypertension » un antécédent.
  if (MALADIES_CONNUES.test(q) && !trouves.has("famille") && !trouves.has("traitement") && !trouves.has("complementaire")) trouves.add("maladies");
  return trouves;
}

function fragments(cas: CasSimule, question: string): Fragment[] {
  const q = normaliser(question);
  const enrichie = enrichir(question);
  const domaines = domainesDe(q);
  const { contenu } = cas;
  const sortie = [...identite(cas, domaines), ...vie(cas, q, domaines), ...medicaux(cas, q, domaines)];
  if (domaines.has("famille")) {
    sortie.push(simple("antecedents_familiaux", "famille", "Antécédents familiaux", contenu.antecedents_familiaux, "Dans la famille : "));
  }
  if (domaines.has("traitement")) {
    sortie.push(...liste(q, "traitement_en_cours", "traitement", "Traitement", contenu.traitements_en_cours, CHAMPS_TRAITEMENT));
  }
  if (domaines.has("constantes") || constantesDemandees(cas, q).length > 0) sortie.push(...fragmentConstantes(cas, q));
  if (domaines.has("motif")) sortie.push(simple("motif", "motif", "Motif", contenu.motif, "Je viens pour ceci : "));
  if (domaines.has("examen")) {
    const nommes = examensNommes(cas, enrichie);
    sortie.push(
      ...(nommes.length > 0
        ? nommes
        : contenu.examen_physique.length === 0
          ? [absente("examen_physique", "Examen physique", "examen_physique")]
          : [{ texte: "Précisez la partie du corps à examiner, ou choisissez-la dans la liste de l'examen physique.", decouvertes: [], auteur: "tuteur" as const }]),
    );
  }
  if (domaines.has("complementaire") && sortie.length === 0) {
    sortie.push({ texte: "Cet examen se demande dans le panneau Examens ; son résultat apparaîtra dans le dossier.", decouvertes: [], auteur: "tuteur" });
  }
  return sortie.length > 0 ? sortie : symptomes(cas, q, enrichie);
}

export function repondre(cas: CasSimule, question: string, diagnostics: readonly string[]): ReponseDialogue {
  const vides = { decouvertes: [], constantes: false, examens_physiques: [] };
  if (demandeDiagnostic(question, diagnostics)) {
    const texte = "Je ne peux pas vous donner le diagnostic : c'est à vous de le construire. Poursuivez l'interrogatoire ou demandez une aide.";
    return { ...vides, message: { auteur: "tuteur", texte, disponible: true } };
  }
  const trouves = fragments(cas, question);
  if (trouves.length === 0) {
    const texte = `${NON_DISPONIBLE} : question non reconnue. Reformulez avec un seul sujet, par exemple « Depuis quand avez-vous ces symptômes ? » ou « Prenez-vous un traitement ? ».`;
    return { ...vides, message: { auteur: "tuteur", texte, disponible: false } };
  }
  // Ce qui est connu d'abord, pour que « Non disponible » n'ouvre que les réponses vides.
  const estConnu = (f: Fragment) => !f.texte.startsWith(NON_DISPONIBLE);
  const tries = [...trouves.filter(estConnu), ...trouves.filter((f) => !estConnu(f))];
  return {
    message: {
      auteur: tries.every((f) => f.auteur === "tuteur") ? "tuteur" : "patient",
      texte: tries.map((f) => f.texte).join(" "),
      disponible: tries.some(estConnu),
    },
    decouvertes: tries.flatMap((f) => f.decouvertes),
    constantes: tries.some((f) => f.constantes),
    examens_physiques: tries.flatMap((f) => f.rangs ?? []),
  };
}
