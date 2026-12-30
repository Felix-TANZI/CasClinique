// Données et outils réservés aux tests ; aucun patient réel.
import type { ContenuCas, Pertinence, Seance, SessionOuverte } from "@/contrats";
import type { CasSimule, ReponseSimulee, RequeteSimulee } from "../types";
import { reinitialiser } from "./depot";
import { rubriquesManquantes } from "./dossier";
import type { DonneesInitiales } from "./etat";
import { traiter } from "./routes";

export const MOT_DE_PASSE = "valeur-de-test-uniquement";

const examen = (id: string, nom: string, pertinence: Pertinence, resultat: string | null) => ({
  id,
  nom,
  resultat,
  anatomie: null,
  pertinence,
});

export function contenuFactice(): ContenuCas {
  return {
    motif: "Malaise depuis hier",
    donnees_personnelles: {
      age: "40-49 ans",
      sexe: "Féminin",
      etat_civil: null,
      profession: "Enseignante",
      nombre_enfants: "2",
      groupe_sanguin: null,
    },
    symptomes: [
      {
        nom: "Fièvre",
        localisation: "générale",
        debut: "il y a 2 jours",
        frequence: "le soir",
        duree: null,
        evolution: "stable",
        activite_declenchante: null,
        degre: "modéré",
      },
      {
        nom: "Trouble de la conscience",
        localisation: null,
        debut: "il y a 3 h",
        frequence: null,
        duree: null,
        evolution: "aggravation",
        activite_declenchante: null,
        degre: null,
      },
    ],
    antecedents_familiaux: "Mère diabétique",
    antecedents_medicaux: {
      allergies: [{ manifestation: "éruption", declencheur: "Pénicilline" }],
      maladies: [
        {
          nom: "Asthme",
          periode: "enfance",
          observation: null,
          traitement: null,
          traitement_duree: null,
          traitement_posologie: null,
        },
      ],
      chirurgies: [],
      obstetricaux: { nombre_grossesses: "2", date: null },
    },
    traitements_en_cours: [
      { nom: "Paracétamol", mode_transmission: "orale", debut: "hier", observation: null, efficacite: "partielle" },
    ],
    mode_de_vie: {
      qualite_eau: "Eau de forage",
      moustiquaire: null,
      animal_compagnie: "un chien",
      voyages: [{ lieu: "Zone rurale", frequence: null, duree: "une semaine" }],
      activites_physiques: [{ nom: "Marche", frequence: "chaque jour" }],
      addictions: [{ nom: "Tabac", frequence: "5 par jour", duree: null }],
    },
    constantes: [
      { nom: "Température", valeur: "39", unite: "°C" },
      { nom: "Tension artérielle", valeur: "110/70", unite: "mmHg" },
    ],
    examen_physique: [
      { nom: "Abdomen", resultat: "Souple" },
      { nom: "Poumons", resultat: null },
      { nom: "Peau", resultat: "Pas d'ictère" },
    ],
    examens_complementaires: [
      examen("source-a", "Dosage alpha", "indispensable", "Élevé"),
      examen("source-b", "Imagerie bêta", "indispensable", "Anomalie"),
      examen("source-c", "Mesure gamma", "pertinent", null),
      examen("source-d", "Bilan delta", "inutile", null),
      examen("source-e", "Recherche epsilon", "inutile", null),
    ],
    solution: {
      diagnostic: "Syndrome zêta aigu",
      differentiels: ["Maladie êta (forme lente)", "Maladie thêta"],
      indices_cles: [
        { id: "indice-1", libelle: "Indice secret iota", poids: [{ hypothese: "Syndrome zêta aigu", valeur: 3 }] },
      ],
      signes_gravite: ["Trouble de la conscience", "Ictère"],
      conduite_a_tenir: ["Surveiller de près", "Traiter sans délai"],
      explication: "Explication confidentielle du cas.",
      sources: [
        { titre: "Référence confidentielle", organisme: "Organisme", annee: "2024", lien: "https://exemple.org/reference" },
      ],
      aides: ["Première piste", "Deuxième piste", "Troisième piste", "Le syndrome zêta aigu explique tout"],
    },
  };
}

export function casFactice(modifications: Partial<CasSimule> = {}): CasSimule {
  const contenu = modifications.contenu ?? contenuFactice();
  const date = "2026-01-01T00:00:00.000Z";
  return {
    id: "cas-1",
    code: "TST-001",
    fictif: true,
    statut: "valide",
    specialite_id: "infectiologie",
    pathologie: "Pathologie kappa",
    difficulte: 1,
    motif: contenu.motif,
    champs_suspects_restants: 0,
    rubriques_manquantes: rubriquesManquantes(contenu),
    modifie_le: date,
    version: 1,
    contenu,
    provenance: [],
    champs_suspects: [],
    historique: [{ version: 1, date, auteur: "Équipe", action: "creation", commentaire: null }],
    conduites_leurres: ["Attendre une semaine", "Ne rien faire"],
    synonymes_diagnostic: ["Zêta aigu"],
    ...modifications,
  };
}

export function donneesFactices(cas: CasSimule[] = [casFactice()]): DonneesInitiales {
  return {
    cas,
    specialites: [
      { id: "infectiologie", nom: "Infectiologie", pathologies: ["Pathologie kappa"], nombre_cas: 0, active: true },
      { id: "cardiologie", nom: "Cardiologie", pathologies: [], nombre_cas: 0, active: true },
    ],
    diagnostics: ["Maladie thêta", "Syndrome zêta aigu"],
  };
}

type Options = { corps?: unknown; jeton?: string | null; parametres?: Record<string, string> };

export async function banc(donnees: DonneesInitiales = donneesFactices()) {
  process.env.SIMULATION_MOT_DE_PASSE = MOT_DE_PASSE;
  const temps = { maintenant: Date.parse("2026-01-10T08:00:00.000Z") };
  const etat = await reinitialiser(donnees, { horloge: () => temps.maintenant });

  const appeler = (methode: RequeteSimulee["methode"], chemin: string, o: Options = {}): Promise<ReponseSimulee> =>
    traiter(donnees, {
      methode,
      chemin,
      parametres: new URLSearchParams(o.parametres),
      corps: o.corps ?? null,
      jeton: o.jeton ?? null,
    });

  const client = async (identifiant: string) => {
    const connexion = await appeler("POST", "/auth/login", { corps: { identifiant, mot_de_passe: MOT_DE_PASSE } });
    const { jeton } = connexion.corps as SessionOuverte;
    return {
      jeton,
      lire: (chemin: string, parametres: Record<string, string> = {}) => appeler("GET", chemin, { jeton, parametres }),
      poster: (chemin: string, corps?: unknown) => appeler("POST", chemin, { jeton, corps }),
      modifier: (chemin: string, corps?: unknown) => appeler("PATCH", chemin, { jeton, corps }),
    };
  };
  return { etat, temps, appeler, client };
}

export type Client = Awaited<ReturnType<Awaited<ReturnType<typeof banc>>["client"]>>;

export async function ouvrir(client: Client): Promise<Seance> {
  return (await client.poster("/sessions")).corps as Seance;
}

export function idDe(liste: readonly { id: string; nom?: string; libelle?: string }[], nom: string): string {
  const trouve = liste.find((e) => e.nom === nom || e.libelle === nom);
  if (!trouve) throw new Error(`Introuvable : ${nom}`);
  return trouve.id;
}
