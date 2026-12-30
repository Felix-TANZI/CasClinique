import { createHmac, randomUUID } from "node:crypto";
import type { ContenuCas, Extraction, Provenance, Utilisateur } from "@/contrats";
import type { CasSimule } from "../types";
import { journaliser } from "./audit";
import { rubriquesManquantes } from "./dossier";
import { conflit } from "./erreurs";
import { dateIso, type Etat } from "./etat";
import { normaliser } from "./texte";

export const DUREE_EXTRACTION_MS = 3_000;
const AUTEUR_AGENT = "Agent d'extraction (simulé)";

// Dossiers inventés, tels qu'un agent les transmettrait : des rubriques y manquent.
export type Consultation = {
  identifiant: string;
  specialite: string;
  pathologie: string;
  difficulte: 1 | 2 | 3;
  motif: string;
  age: string | null;
  sexe: string | null;
  symptomes: { nom: string; debut: string | null }[];
  constantes?: ContenuCas["constantes"];
  examen_physique?: ContenuCas["examen_physique"];
  traitements?: string[];
  suspect?: { champ: string; extrait: string; raison: string };
};

export const CONSULTATIONS_FICTIVES: readonly Consultation[] = [
  {
    identifiant: "consultation-fictive-1",
    specialite: "infectiologie",
    pathologie: "Fièvre à explorer",
    difficulte: 2,
    motif: "Fièvre et toux depuis 5 jours, adressé par [NOM MASQUÉ]",
    age: "30-39 ans",
    sexe: "Masculin",
    symptomes: [{ nom: "Fièvre", debut: "il y a 5 jours" }, { nom: "Toux", debut: null }],
    examen_physique: [{ nom: "Poumons", resultat: null }],
    traitements: ["Paracétamol"],
    suspect: { champ: "motif", extrait: "adressé par [NOM MASQUÉ]", raison: "Nom de personne possible" },
  },
  {
    identifiant: "consultation-fictive-2",
    specialite: "cardiologie",
    pathologie: "Palpitations à explorer",
    difficulte: 1,
    motif: "Palpitations par crises",
    age: "40-49 ans",
    sexe: "Féminin",
    symptomes: [{ nom: "Palpitations", debut: "il y a 2 semaines, après [DATE MASQUÉE]" }],
    constantes: [{ nom: "Fréquence cardiaque", valeur: "92", unite: "/min" }],
    suspect: { champ: "symptomes.0.debut", extrait: "[DATE MASQUÉE]", raison: "Date précise possible" },
  },
];

/** Empreinte à sens unique : l'identifiant de consultation n'est jamais conservé. */
export const empreinteConsultation = (cle: Buffer, identifiant: string): string =>
  createHmac("sha256", cle).update(identifiant.trim()).digest("hex");

/** Une information absente reste vide : rien n'est déduit ni complété. */
export function structurer(c: Consultation): ContenuCas {
  return {
    motif: c.motif,
    donnees_personnelles: { age: c.age, sexe: c.sexe, etat_civil: null, profession: null, nombre_enfants: null, groupe_sanguin: null },
    symptomes: c.symptomes.map((s) => ({
      ...s,
      localisation: null,
      frequence: null,
      duree: null,
      evolution: null,
      activite_declenchante: null,
      degre: null,
    })),
    antecedents_familiaux: null,
    antecedents_medicaux: { allergies: [], maladies: [], chirurgies: [], obstetricaux: null },
    traitements_en_cours: (c.traitements ?? []).map((nom) => ({ nom, mode_transmission: null, debut: null, observation: null, efficacite: null })),
    mode_de_vie: { qualite_eau: null, moustiquaire: null, animal_compagnie: null, voyages: [], activites_physiques: [], addictions: [] },
    constantes: c.constantes ?? [],
    examen_physique: c.examen_physique ?? [],
    examens_complementaires: [],
    solution: {
      diagnostic: "",
      differentiels: [],
      indices_cles: [],
      signes_gravite: [],
      conduite_a_tenir: [],
      explication: "",
      sources: [],
      aides: ["", "", "", ""],
    },
  };
}

const CHAMPS_RUBRIQUES = {
  donnees_personnelles: "donnees_personnelles",
  motif: "motif",
  symptomes: "symptomes",
  antecedents_familiaux: "antecedents_familiaux",
  antecedents_medicaux: "antecedents_medicaux",
  traitement_en_cours: "traitements_en_cours",
  mode_de_vie: "mode_de_vie",
  constantes: "constantes",
  examen_physique: "examen_physique",
  examens_complementaires: "examens_complementaires",
} as const;

export function creerCasExtrait(consultation: Consultation, code: string, specialiteId: string, date: string): CasSimule {
  const contenu = structurer(consultation);
  const manquantes = rubriquesManquantes(contenu);
  const provenance = Object.entries(CHAMPS_RUBRIQUES).map(
    ([rubrique, champ]): Provenance => ({
      champ,
      statut: manquantes.some((m) => m === rubrique) ? "absent" : "present",
      auteur: null,
      source: null,
    }),
  );
  const id = randomUUID();
  const champs_suspects = consultation.suspect ? [{ id: `${id}-suspect-1`, ...consultation.suspect, traite: false }] : [];
  return {
    id,
    code,
    fictif: true,
    statut: "a_verifier",
    specialite_id: specialiteId,
    pathologie: consultation.pathologie,
    difficulte: consultation.difficulte,
    motif: contenu.motif,
    champs_suspects_restants: champs_suspects.length,
    rubriques_manquantes: manquantes,
    modifie_le: date,
    version: 1,
    contenu,
    provenance,
    champs_suspects,
    historique: [{ version: 1, date, auteur: AUTEUR_AGENT, action: "creation", commentaire: "Donnée fictive, extraite pour la démonstration." }],
    conduites_leurres: [],
    synonymes_diagnostic: [],
  };
}

function prochainCode(etat: Etat): string {
  const numeros = etat.cas.map((c) => Number(/^EXT-(\d+)$/.exec(c.code)?.[1] ?? 0));
  return `EXT-${String(Math.max(0, ...numeros) + 1).padStart(3, "0")}`;
}

/** Ajoute les consultations nouvelles et ignore celles dont l'empreinte est déjà connue. */
export function integrer(etat: Etat, consultations: readonly Consultation[]) {
  let doublons = 0;
  const erreurs: Extraction["erreurs"] = [];
  const crees: CasSimule[] = [];
  for (const consultation of consultations) {
    const empreinte = empreinteConsultation(etat.cle_empreinte, consultation.identifiant);
    if (etat.empreintes_consultations.has(empreinte)) {
      doublons += 1;
      continue;
    }
    const specialite = etat.specialites.find((s) => normaliser(s.nom) === normaliser(consultation.specialite));
    if (!specialite) {
      erreurs.push({ code: "specialite_inconnue", message: "Une consultation relève d'une spécialité non déclarée." });
      continue;
    }
    const cas = creerCasExtrait(consultation, prochainCode(etat), specialite.id, dateIso(etat));
    etat.empreintes_consultations.add(empreinte);
    etat.cas.push(cas);
    crees.push(cas);
  }
  return { crees, doublons, erreurs };
}

export function lancerExtraction(etat: Etat, utilisateur: Utilisateur): Extraction {
  if (etat.extractions.some((e) => e.vue.statut === "en_cours")) {
    throw conflit("extraction_en_cours", "Une extraction est déjà en cours. Attendez sa fin.");
  }
  const vue: Extraction = {
    id: randomUUID(),
    statut: "en_cours",
    lancee_le: dateIso(etat),
    terminee_le: null,
    auteur: utilisateur.nom_affiche,
    consultations_lues: 0,
    cas_crees: 0,
    doublons_ignores: 0,
    champs_suspects: 0,
    erreurs: [],
  };
  etat.extractions.push({ vue, fin: etat.horloge() + DUREE_EXTRACTION_MS });
  journaliser(etat, { acteur: utilisateur.identifiant, role: utilisateur.role, action: "extraction", cible: "lancement", resultat: "succes" });
  return { ...vue };
}

/** Appelée à chaque requête : termine les extractions arrivées à échéance. */
export function terminerExtractions(etat: Etat): void {
  for (const { vue, fin } of etat.extractions) {
    if (vue.statut !== "en_cours" || fin > etat.horloge()) continue;
    const { crees, doublons, erreurs } = integrer(etat, CONSULTATIONS_FICTIVES);
    vue.consultations_lues = CONSULTATIONS_FICTIVES.length;
    vue.cas_crees = crees.length;
    vue.doublons_ignores = doublons;
    vue.champs_suspects = crees.reduce((n, c) => n + c.champs_suspects_restants, 0);
    vue.erreurs = erreurs;
    vue.terminee_le = dateIso(etat, fin);
    vue.statut = erreurs.length === 0 ? "reussie" : erreurs.length < CONSULTATIONS_FICTIVES.length ? "partielle" : "echouee";
    journaliser(etat, { acteur: "agent", role: "agent", action: "extraction", cible: `${crees.length} cas créés`, resultat: vue.statut === "echouee" ? "echec" : "succes" });
  }
}
