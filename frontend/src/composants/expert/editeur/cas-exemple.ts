import type { CasDetail, Provenance } from "@/contrats";

// Cas inventé, réservé aux tests de l'éditeur.
const symptome = (nom: string, debut: string | null) => ({
  nom,
  debut,
  localisation: null,
  frequence: null,
  duree: null,
  evolution: null,
  activite_declenchante: null,
  degre: null,
});
const trace = (champ: string, statut: Provenance["statut"], source: string | null = null): Provenance => ({
  champ,
  statut,
  auteur: statut === "ajoute" ? "Équipe pédagogique" : null,
  source,
});
const NOMS = ["Hypothèse A", "Hypothèse B", "Hypothèse C", "Hypothèse D"];
const indice = (id: string, valeurs: number[]) => ({
  id,
  libelle: `Indice ${id}`,
  poids: NOMS.map((hypothese, i) => ({ hypothese, valeur: valeurs[i] ?? 0 })),
});

export const CAS_EXEMPLE: CasDetail = {
  id: "exemple",
  code: "EXE-001",
  fictif: true,
  statut: "a_verifier",
  specialite_id: "infectiologie",
  pathologie: "Hypothèse A",
  difficulte: 2,
  motif: "Fièvre, adressé par [NOM MASQUÉ]",
  champs_suspects_restants: 2,
  rubriques_manquantes: ["antecedents_familiaux"],
  modifie_le: "2026-12-21T09:10:00.000Z",
  version: 1,
  contenu: {
    motif: "Fièvre, adressé par [NOM MASQUÉ]",
    donnees_personnelles: { age: "20-29 ans", sexe: "Féminin", etat_civil: null, profession: null, nombre_enfants: null, groupe_sanguin: null },
    symptomes: [symptome("Fièvre", "il y a 10 jours"), symptome("Toux", "il y a 2 jours"), symptome("Fatigue", null)],
    antecedents_familiaux: null,
    antecedents_medicaux: { allergies: [], maladies: [], chirurgies: [], obstetricaux: null },
    traitements_en_cours: [],
    mode_de_vie: { qualite_eau: "Eau de puits, [LIEU MASQUÉ]", moustiquaire: null, animal_compagnie: null, voyages: [], activites_physiques: [], addictions: [] },
    constantes: [{ nom: "Température", valeur: "39", unite: "°C" }],
    examen_physique: [{ nom: "Abdomen", resultat: "Souple" }],
    examens_complementaires: [{ id: "x1", nom: "Hémoculture", resultat: null, anatomie: "sang", pertinence: "indispensable" }],
    solution: {
      diagnostic: "Hypothèse A",
      differentiels: ["Hypothèse B", "Hypothèse C", "Hypothèse D"],
      indices_cles: [indice("1", [3, -1, -2, 1]), indice("2", [1, 0, 2, -3])],
      signes_gravite: ["Choc"],
      conduite_a_tenir: ["Traiter selon le protocole."],
      explication: "Explication d’exemple.",
      sources: [{ titre: "Guide", organisme: "Organisme", annee: "2025", lien: "https://exemple.org/guide" }],
      aides: ["Un", "Deux", "Trois", "Quatre"],
    },
  },
  provenance: [
    trace("motif", "present"),
    trace("donnees_personnelles.age", "present"),
    trace("donnees_personnelles.profession", "absent"),
    trace("symptomes", "present"),
    trace("symptomes.2.debut", "absent"),
    trace("antecedents_familiaux", "absent"),
    trace("solution.diagnostic", "ajoute"),
    trace("solution.signes_gravite", "ajoute", "Guide, 2025"),
    trace("solution.sources", "ajoute"),
  ],
  champs_suspects: [
    { id: "s1", champ: "motif", extrait: "[NOM MASQUÉ]", raison: "Nom de personne possible", traite: false },
    { id: "s2", champ: "mode_de_vie.qualite_eau", extrait: "[LIEU MASQUÉ]", raison: "Lieu précis possible", traite: false },
  ],
  historique: [{ version: 1, date: "2026-12-21T09:10:00.000Z", auteur: "Équipe pédagogique", action: "creation", commentaire: null }],
};
