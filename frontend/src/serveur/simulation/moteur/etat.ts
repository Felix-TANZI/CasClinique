import type {
  Aide,
  Bilan,
  Competence,
  Decouverte,
  EvenementAudit,
  Extraction,
  MessageDialogue,
  SaisieIncoherence,
  Specialite,
  Utilisateur,
} from "@/contrats";
import type { CasSimule } from "../types";

export type Compte = { utilisateur: Utilisateur; sel: string; empreinte: string };
export type Observation = {
  utilisateur_id: string;
  seance_id: string;
  competence: Competence;
  pathologie: string;
  reussite: boolean;
};
export type SeanceInterne = {
  id: string;
  utilisateur_id: string;
  statut: "en_cours" | "terminee";
  cas: CasSimule; // Copie figée : une correction ultérieure ne change pas la séance.
  specialite: string;
  raison: string;
  competence_ciblee: Competence;
  commencee_le: string;
  terminee_le: string | null;
  decouvertes: Decouverte[];
  messages: MessageDialogue[];
  examens_physiques: { id: string; nom: string; rang: number | null; demande: boolean }[]; // null : constantes
  examens: { id: string; nom: string; source_id: string; demande: boolean }[];
  conduites: { id: string; libelle: string; attendue: boolean }[];
  hypotheses: string[];
  hypotheses_emises: string[];
  erreurs_vues: string[];
  erreurs_depuis_aide: number;
  aides: Aide[];
  bilan: Bilan | null;
};
export type IncoherenceInterne = SaisieIncoherence & {
  id: string;
  cas_id: string;
  auteur: string;
  creee_le: number;
};
export type ExtractionInterne = { vue: Extraction; fin: number };

export type DonneesInitiales = {
  cas: readonly CasSimule[];
  specialites: readonly Specialite[];
  diagnostics: readonly string[];
};
export type Etat = {
  horloge: () => number;
  comptes: Compte[];
  jetons: Map<string, { utilisateur_id: string; expire: number }>;
  specialites: Omit<Specialite, "nombre_cas">[];
  diagnostics: string[];
  cas: CasSimule[];
  seances: SeanceInterne[];
  observations: Observation[];
  incoherences: IncoherenceInterne[];
  extractions: ExtractionInterne[];
  empreintes_consultations: Set<string>;
  cle_empreinte: Buffer;
  audit: EvenementAudit[];
};

export const dateIso = (etat: Etat, instant = etat.horloge()): string => new Date(instant).toISOString();
