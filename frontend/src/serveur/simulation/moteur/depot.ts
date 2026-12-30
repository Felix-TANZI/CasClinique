import { randomBytes } from "node:crypto";
import type { Role } from "@/contrats";
import { creerCompte } from "./authentification";
import { ErreurMetier } from "./erreurs";
import type { DonneesInitiales, Etat } from "./etat";

type Options = { horloge?: () => number };
// Conservé entre deux rechargements à chaud du serveur de développement.
const global = globalThis as typeof globalThis & { __simulationEtat?: Promise<Etat> | undefined };

const COMPTES_DEMO: [string, string, Role, string | null][] = [
  ["apprenant1", "Apprenant 1", "apprenant", null],
  ["apprenant2", "Apprenant 2", "apprenant", null],
  ["expert.infectio", "Expert infectiologie", "expert", "infectiologie"],
  ["expert.cardio", "Expert cardiologie", "expert", "cardiologie"],
  ["admin", "Administrateur", "administrateur", null],
];

async function creerEtat(donnees: DonneesInitiales, { horloge = Date.now }: Options): Promise<Etat> {
  const motDePasse = process.env.SIMULATION_MOT_DE_PASSE;
  if (!motDePasse) {
    throw new ErreurMetier(
      500,
      "simulation_non_configuree",
      "Définissez la variable d'environnement SIMULATION_MOT_DE_PASSE pour utiliser l'API simulée.",
    );
  }
  const cle = process.env.SIMULATION_CLE_EMPREINTE;
  const comptes = await Promise.all(
    COMPTES_DEMO.map(([identifiant, nom_affiche, role, specialite_id]) =>
      creerCompte({ id: `compte-${identifiant}`, identifiant, nom_affiche, role, specialite_id, actif: true, derniere_connexion: null }, motDePasse),
    ),
  );
  return {
    horloge,
    comptes,
    jetons: new Map(),
    specialites: donnees.specialites.map(({ id, nom, pathologies, active }) => ({ id, nom, pathologies: [...pathologies], active })),
    diagnostics: [...donnees.diagnostics],
    cas: structuredClone([...donnees.cas]),
    seances: [],
    observations: [],
    incoherences: [],
    extractions: [],
    empreintes_consultations: new Set(),
    cle_empreinte: cle ? Buffer.from(cle, "utf8") : randomBytes(32),
    audit: [],
  };
}

export async function obtenirEtat(donnees: DonneesInitiales): Promise<Etat> {
  const promesse = (global.__simulationEtat ??= creerEtat(donnees, {}));
  try {
    return await promesse;
  } catch (erreur) {
    // Un échec de configuration ne doit pas rester en mémoire.
    if (global.__simulationEtat === promesse) global.__simulationEtat = undefined;
    throw erreur;
  }
}

/** Réservé aux tests : repart d'un état neuf, avec une horloge éventuellement fictive. */
export async function reinitialiser(donnees: DonneesInitiales, options: Options = {}): Promise<Etat> {
  global.__simulationEtat = creerEtat(donnees, options);
  return obtenirEtat(donnees);
}
