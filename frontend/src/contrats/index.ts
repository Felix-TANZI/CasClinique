import { z } from "zod";

// Contrats échangés avec l'API. Noms en snake_case, comme côté FastAPI.

export const Role = z.enum(["apprenant", "expert", "administrateur"]);
export type Role = z.infer<typeof Role>;

export const Competence = z.enum([
  "interrogatoire",
  "examen_physique",
  "choix_examens",
  "raisonnement",
  "conduite",
]);
export type Competence = z.infer<typeof Competence>;

// Palier fixé par le serveur ; « non_evalue » ne s'affiche jamais comme 0 %.
export const Palier = z.enum(["non_evalue", "a_travailler", "en_cours", "acquis"]);
export type Palier = z.infer<typeof Palier>;

export const Difficulte = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export type Difficulte = z.infer<typeof Difficulte>;

export const Rubrique = z.enum([
  "donnees_personnelles",
  "motif",
  "symptomes",
  "antecedents_familiaux",
  "antecedents_medicaux",
  "traitement_en_cours",
  "mode_de_vie",
  "constantes",
  "examen_physique",
  "examens_complementaires",
]);
export type Rubrique = z.infer<typeof Rubrique>;

export const ErreurApi = z.object({ code: z.string(), message: z.string() });
export type ErreurApi = z.infer<typeof ErreurApi>;

// --- Comptes -------------------------------------------------------------

export const Utilisateur = z.object({
  id: z.string(),
  identifiant: z.string(),
  nom_affiche: z.string(),
  role: Role,
  specialite_id: z.string().nullable(),
  actif: z.boolean(),
  derniere_connexion: z.string().nullable(),
});
export type Utilisateur = z.infer<typeof Utilisateur>;

export const SessionOuverte = z.object({
  jeton: z.string(),
  expire_le: z.string(),
  utilisateur: Utilisateur,
});
export type SessionOuverte = z.infer<typeof SessionOuverte>;

export const Connexion = z.object({
  identifiant: z.string().trim().min(1, "Saisissez votre identifiant.").max(80),
  mot_de_passe: z.string().min(1, "Saisissez votre mot de passe.").max(200),
});
export type Connexion = z.infer<typeof Connexion>;

export const SaisieUtilisateur = z
  .object({
    identifiant: z.string().trim().min(3, "Trois caractères au minimum.").max(80),
    nom_affiche: z.string().trim().min(2, "Deux caractères au minimum.").max(80),
    role: Role,
    specialite_id: z.string().nullable(),
    mot_de_passe: z.string().min(12, "Douze caractères au minimum.").max(200),
  })
  .refine((u) => u.role !== "expert" || u.specialite_id !== null, {
    path: ["specialite_id"],
    message: "Un expert doit avoir une spécialité.",
  });
export type SaisieUtilisateur = z.infer<typeof SaisieUtilisateur>;

export const ModificationUtilisateur = z.object({
  nom_affiche: z.string().trim().min(2).max(80).optional(),
  role: Role.optional(),
  specialite_id: z.string().nullable().optional(),
  actif: z.boolean().optional(),
});
export type ModificationUtilisateur = z.infer<typeof ModificationUtilisateur>;

export const Specialite = z.object({
  id: z.string(),
  nom: z.string(),
  pathologies: z.array(z.string()),
  nombre_cas: z.number().int(),
  active: z.boolean(),
});
export type Specialite = z.infer<typeof Specialite>;

export const SaisieSpecialite = z.object({
  nom: z.string().trim().min(3, "Trois caractères au minimum.").max(60),
  pathologies: z.array(z.string().trim().min(2).max(80)).max(50),
});
export type SaisieSpecialite = z.infer<typeof SaisieSpecialite>;

// --- Cas clinique --------------------------------------------------------

const texte = z.string().nullable();

export const Symptome = z.object({
  nom: z.string(),
  localisation: texte,
  debut: texte,
  frequence: texte,
  duree: texte,
  evolution: texte,
  activite_declenchante: texte,
  degre: texte,
});
export type Symptome = z.infer<typeof Symptome>;

export const Pertinence = z.enum(["indispensable", "pertinent", "inutile"]);
export type Pertinence = z.infer<typeof Pertinence>;

export const ExamenComplementaire = z.object({
  id: z.string(),
  nom: z.string(),
  resultat: texte,
  anatomie: texte,
  pertinence: Pertinence,
});
export type ExamenComplementaire = z.infer<typeof ExamenComplementaire>;

export const Source = z.object({
  titre: z.string(),
  organisme: z.string(),
  annee: z.string(),
  lien: z.url({ protocol: /^https?$/ }),
});
export type Source = z.infer<typeof Source>;

// Poids de -3 (contre) à +3 (pour) de chaque indice sur chaque hypothèse.
export const IndiceCle = z.object({
  id: z.string(),
  libelle: z.string(),
  poids: z.array(z.object({ hypothese: z.string(), valeur: z.number().int().min(-3).max(3) })),
});
export type IndiceCle = z.infer<typeof IndiceCle>;

export const Solution = z.object({
  diagnostic: z.string(),
  differentiels: z.array(z.string()),
  indices_cles: z.array(IndiceCle),
  signes_gravite: z.array(z.string()),
  conduite_a_tenir: z.array(z.string()),
  explication: z.string(),
  sources: z.array(Source),
  aides: z.array(z.string()).length(4),
});
export type Solution = z.infer<typeof Solution>;

export const ContenuCas = z.object({
  motif: z.string().trim().min(1, "Le motif est obligatoire."),
  donnees_personnelles: z.object({
    age: texte,
    sexe: texte,
    etat_civil: texte,
    profession: texte,
    nombre_enfants: texte,
    groupe_sanguin: texte,
  }),
  symptomes: z.array(Symptome),
  antecedents_familiaux: texte,
  antecedents_medicaux: z.object({
    allergies: z.array(z.object({ manifestation: texte, declencheur: texte })),
    maladies: z.array(
      z.object({
        nom: z.string(),
        periode: texte,
        observation: texte,
        traitement: texte,
        traitement_duree: texte,
        traitement_posologie: texte,
      }),
    ),
    chirurgies: z.array(z.object({ nom: z.string(), date: texte })),
    obstetricaux: z.object({ nombre_grossesses: texte, date: texte }).nullable(),
  }),
  traitements_en_cours: z.array(
    z.object({
      nom: z.string(),
      mode_transmission: texte,
      debut: texte,
      observation: texte,
      efficacite: texte,
    }),
  ),
  mode_de_vie: z.object({
    qualite_eau: texte,
    moustiquaire: texte,
    animal_compagnie: texte,
    voyages: z.array(z.object({ lieu: z.string(), frequence: texte, duree: texte })),
    activites_physiques: z.array(z.object({ nom: z.string(), frequence: texte })),
    addictions: z.array(z.object({ nom: z.string(), frequence: texte, duree: texte })),
  }),
  constantes: z.array(z.object({ nom: z.string(), valeur: z.string(), unite: texte })),
  examen_physique: z.array(z.object({ nom: z.string(), resultat: texte })),
  examens_complementaires: z.array(ExamenComplementaire),
  solution: Solution,
});
export type ContenuCas = z.infer<typeof ContenuCas>;

export const StatutCas = z.enum(["brouillon", "a_verifier", "valide", "rejete"]);
export type StatutCas = z.infer<typeof StatutCas>;

export const Provenance = z.object({
  champ: z.string(), // Chemin pointé, par exemple « solution.diagnostic ».
  statut: z.enum(["present", "absent", "ajoute"]),
  auteur: texte,
  source: texte,
});
export type Provenance = z.infer<typeof Provenance>;

export const ChampSuspect = z.object({
  id: z.string(),
  champ: z.string(),
  extrait: z.string(),
  raison: z.string(),
  traite: z.boolean(),
});
export type ChampSuspect = z.infer<typeof ChampSuspect>;

export const CasResume = z.object({
  id: z.string(),
  code: z.string(),
  fictif: z.boolean(),
  statut: StatutCas,
  specialite_id: z.string(),
  pathologie: z.string(),
  difficulte: Difficulte,
  motif: z.string(),
  champs_suspects_restants: z.number().int(),
  rubriques_manquantes: z.array(Rubrique),
  modifie_le: z.string(),
});
export type CasResume = z.infer<typeof CasResume>;

export const VersionCas = z.object({
  version: z.number().int(),
  date: z.string(),
  auteur: z.string(),
  action: z.enum(["creation", "correction", "validation", "rejet"]),
  commentaire: texte,
});
export type VersionCas = z.infer<typeof VersionCas>;

export const CasDetail = CasResume.extend({
  version: z.number().int(),
  contenu: ContenuCas,
  provenance: z.array(Provenance),
  champs_suspects: z.array(ChampSuspect),
  historique: z.array(VersionCas),
  // Absents de l'API simulée : l'éditeur ne les montre que s'ils sont fournis.
  conduites_leurres: z.array(z.string()).optional(),
  synonymes_diagnostic: z.array(z.string()).optional(),
});
export type CasDetail = z.infer<typeof CasDetail>;

export const FiltreCas = z.object({
  recherche: z.string().max(100).optional(),
  specialite_id: z.string().optional(),
  pathologie: z.string().optional(),
  difficulte: z.coerce.number().int().min(1).max(3).optional(),
  statut: StatutCas.optional(),
  tri: z.enum(["modifie_le", "pathologie", "difficulte", "code"]).default("modifie_le"),
  ordre: z.enum(["asc", "desc"]).default("desc"),
  page: z.coerce.number().int().min(1).default(1),
  taille: z.coerce.number().int().min(1).max(100).default(20),
});
export type FiltreCas = z.infer<typeof FiltreCas>;

export const page = <T extends z.ZodType>(element: T) =>
  z.object({ elements: z.array(element), total: z.number().int(), page: z.number().int() });
export const PageCas = page(CasResume);
export type PageCas = z.infer<typeof PageCas>;

// `version` évite d'écraser la correction d'un autre expert (réponse 409).
export const CorrectionCas = z.object({
  version: z.number().int(),
  pathologie: z.string().min(1),
  difficulte: Difficulte,
  contenu: ContenuCas,
  provenance: z.array(Provenance),
  champs_suspects_traites: z.array(z.string()),
  commentaire: z.string().max(500).nullable(),
  conduites_leurres: z.array(z.string().trim().min(2).max(500)).max(20).optional(),
  synonymes_diagnostic: z.array(z.string().trim().min(2).max(200)).max(30).optional(),
});
export type CorrectionCas = z.infer<typeof CorrectionCas>;

export const DecisionCas = z
  .object({
    version: z.number().int(),
    decision: z.enum(["valide", "rejete"]),
    commentaire: z.string().trim().max(500).nullable(),
  })
  .refine((d) => d.decision === "valide" || !!d.commentaire, {
    path: ["commentaire"],
    message: "Indiquez le motif du rejet.",
  });
export type DecisionCas = z.infer<typeof DecisionCas>;

export const StatutIncoherence = z.enum(["signalee", "transmise", "traitee"]);
export type StatutIncoherence = z.infer<typeof StatutIncoherence>;

export const SaisieIncoherence = z.object({
  champ: z.string().min(1, "Choisissez un champ."),
  description: z.string().trim().min(10, "Dix caractères au minimum.").max(1000),
});
export type SaisieIncoherence = z.infer<typeof SaisieIncoherence>;

export const Incoherence = SaisieIncoherence.extend({
  id: z.string(),
  cas_id: z.string(),
  cas_code: z.string(),
  statut: StatutIncoherence,
  auteur: z.string(),
  etapes: z.array(z.object({ statut: StatutIncoherence, date: z.string() })),
  reponse: texte,
});
export type Incoherence = z.infer<typeof Incoherence>;

// --- Séance --------------------------------------------------------------

export const Decouverte = z.object({
  id: z.string(),
  rubrique: Rubrique,
  libelle: z.string(),
  valeur: z.string(),
  disponible: z.boolean(),
});
export type Decouverte = z.infer<typeof Decouverte>;

export const MessageDialogue = z.object({
  id: z.string(),
  auteur: z.enum(["apprenant", "patient", "tuteur"]),
  texte: z.string(),
  disponible: z.boolean(),
});
export type MessageDialogue = z.infer<typeof MessageDialogue>;

export const Aide = z.object({
  niveau: z.number().int().min(1).max(4),
  type: z.enum(["orientation", "focalisation", "interpretation", "explication"]),
  texte: z.string(),
});
export type Aide = z.infer<typeof Aide>;

// Vue de l'apprenant : ni pathologie, ni pertinence des examens, ni solution.
export const Seance = z.object({
  id: z.string(),
  statut: z.enum(["en_cours", "terminee"]),
  cas: z.object({
    code: z.string(),
    fictif: z.boolean(),
    specialite: z.string(),
    difficulte: Difficulte,
    motif: z.string(),
  }),
  raison_du_choix: z.string(),
  commencee_le: z.string(),
  decouvertes: z.array(Decouverte),
  messages: z.array(MessageDialogue),
  examens_physiques: z.array(z.object({ id: z.string(), nom: z.string(), demande: z.boolean() })),
  examens: z.array(z.object({ id: z.string(), nom: z.string(), demande: z.boolean() })),
  conduites_proposees: z.array(z.object({ id: z.string(), libelle: z.string() })),
  hypotheses: z.array(z.string()),
  aides: z.array(Aide),
  points_retires: z.number().int(),
  aide_suggeree: z.boolean(), // Vrai après deux erreurs, sans pénalité tant qu'elle n'est pas acceptée.
});
export type Seance = z.infer<typeof Seance>;

export const ActionSeance = z.discriminatedUnion("type", [
  z.object({ type: z.literal("examen_physique"), cible: z.string() }),
  z.object({ type: z.literal("examen"), cible: z.string() }),
  z.object({ type: z.literal("ajouter_hypothese"), cible: z.string().trim().min(2).max(120) }),
  z.object({ type: z.literal("retirer_hypothese"), cible: z.string() }),
]);
export type ActionSeance = z.infer<typeof ActionSeance>;

export const SaisieMessage = z.object({ texte: z.string().trim().min(2).max(300) });
export type SaisieMessage = z.infer<typeof SaisieMessage>;

export const SaisieDiagnostic = z.object({
  diagnostic: z.string().trim().min(2, "Indiquez votre diagnostic.").max(120),
  differentiels: z.array(z.string().trim().min(2).max(120)).max(6),
  justification: z.string().trim().min(20, "Justifiez en vingt caractères au minimum.").max(2000),
  conduites: z.array(z.string()).min(1, "Choisissez au moins une conduite à tenir."),
  confiance: z.number().int().min(1, "Indiquez votre niveau de confiance.").max(4),
});
export type SaisieDiagnostic = z.infer<typeof SaisieDiagnostic>;

export const ErreurTypique = z.enum([
  "conclusion_prematuree",
  "differentiel_oublie",
  "examen_inutile",
  "signe_gravite_ignore",
]);
export type ErreurTypique = z.infer<typeof ErreurTypique>;

// Ce que les règles pondérées du module expert disent d'une hypothèse, preuves à l'appui.
export const AnalyseHypothese = z.object({
  hypothese: z.string(),
  score: z.number(),
  pour: z.array(z.object({ indice: z.string(), poids: z.number() })),
  contre: z.array(z.object({ indice: z.string(), poids: z.number() })),
  proposee: z.boolean(),
});
export type AnalyseHypothese = z.infer<typeof AnalyseHypothese>;

export const Bilan = z.object({
  seance_id: z.string(),
  cas_code: z.string(),
  fictif: z.boolean(),
  motif: z.string(),
  score: z.number().min(0).max(100),
  bareme: z.array(
    z.object({
      critere: z.enum(["diagnostic", "differentiels", "examens", "conduite"]),
      points: z.number(),
      maximum: z.number(),
      acquis: z.array(z.string()),
      manques: z.array(z.string()),
      commentaire: z.string(),
    }),
  ),
  points_retires: z.number().int(),
  aides_utilisees: z.number().int(),
  classement: z.enum(["exact", "differentiel", "faux"]),
  reponse: SaisieDiagnostic,
  conduites_proposees: z.array(z.object({ id: z.string(), libelle: z.string(), attendue: z.boolean() })),
  reference: Solution,
  erreurs: z.array(z.object({ type: ErreurTypique, detail: z.string() })),
  maitrises: z.array(
    z.object({ competence: Competence, avant: z.number().min(0).max(1), apres: z.number().min(0).max(1) }),
  ),
  analyse: z.array(AnalyseHypothese).optional(), // Absente de l'API simulée.
});
export type Bilan = z.infer<typeof Bilan>;

export const Progression = z.object({
  recommandation: z
    .object({
      specialite: z.string(),
      motif: z.string(),
      difficulte: Difficulte,
      competence_ciblee: Competence,
      raison: z.string(),
    })
    .nullable(),
  seance_en_cours: z.string().nullable(),
  competences: z.array(
    z.object({
        competence: Competence,
        maitrise: z.number().min(0).max(1),
        palier: Palier,
        observations: z.number().int(),
      }),
  ),
  maitrises: z.array(
    z.object({
      competence: Competence,
      pathologie: z.string(),
      maitrise: z.number().min(0).max(1),
      palier: Palier,
      observations: z.number().int(),
    }),
  ),
  erreurs: z.array(z.object({ type: ErreurTypique, nombre: z.number().int() })),
  historique: z.array(
    z.object({
      seance_id: z.string(),
      cas_code: z.string(),
      specialite: z.string(),
      pathologie: z.string(),
      difficulte: Difficulte,
      score: z.number(),
      terminee_le: z.string(),
    }),
  ),
});
export type Progression = z.infer<typeof Progression>;

// --- Administration ------------------------------------------------------

export const Extraction = z.object({
  id: z.string(),
  statut: z.enum(["en_cours", "reussie", "partielle", "echouee"]),
  lancee_le: z.string(),
  terminee_le: z.string().nullable(),
  auteur: z.string(),
  consultations_lues: z.number().int(),
  cas_crees: z.number().int(),
  doublons_ignores: z.number().int(),
  champs_suspects: z.number().int(),
  erreurs: z.array(z.object({ code: z.string(), message: z.string() })),
});
export type Extraction = z.infer<typeof Extraction>;

export const EvenementAudit = z.object({
  id: z.string(),
  date: z.string(),
  acteur: z.string(),
  role: z.enum(["apprenant", "expert", "administrateur", "agent"]),
  action: z.enum(["connexion", "extraction", "correction", "validation", "rejet", "retour", "export", "compte", "specialite"]),
  cible: z.string(),
  resultat: z.enum(["succes", "refus", "echec"]),
});
export type EvenementAudit = z.infer<typeof EvenementAudit>;
export const PageAudit = page(EvenementAudit);
export type PageAudit = z.infer<typeof PageAudit>;
