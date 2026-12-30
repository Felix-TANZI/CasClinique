import type { Bilan, Progression } from "@/contrats";

// Données inventées, réservées aux tests d'écran.
export const PROGRESSION: Progression = {
  recommandation: { specialite: "Cardiologie", motif: "Douleur thoracique", difficulte: 2, competence_ciblee: "choix_examens", raison: "Vos examens sont à consolider." },
  seance_en_cours: null,
  competences: [
    { competence: "interrogatoire", maitrise: 0.2, palier: "non_evalue", observations: 0 },
    { competence: "examen_physique", maitrise: 0.13, palier: "a_travailler", observations: 1 },
    { competence: "choix_examens", maitrise: 0.6, palier: "en_cours", observations: 3 },
    { competence: "raisonnement", maitrise: 0.97, palier: "acquis", observations: 4 },
    { competence: "conduite", maitrise: 0.58, palier: "en_cours", observations: 2 },
  ],
  maitrises: [{ competence: "raisonnement", pathologie: "Paludisme", maitrise: 0.58, palier: "en_cours", observations: 1 }],
  erreurs: [{ type: "examen_inutile", nombre: 2 }],
  historique: [
    { seance_id: "s1", cas_code: "INF-001", specialite: "Infectiologie", pathologie: "Paludisme", difficulte: 1, score: 45, terminee_le: "2026-12-20T10:00:00.000Z" },
  ],
};

export const BILAN: Bilan = {
  seance_id: "s1",
  cas_code: "INF-001",
  fictif: true,
  motif: "Fièvre",
  score: 35,
  bareme: [
    { critere: "diagnostic", points: 0, maximum: 40, acquis: [], manques: ["Paludisme simple"], commentaire: "Un autre diagnostic explique mieux le tableau." },
    { critere: "differentiels", points: 10, maximum: 20, acquis: ["Grippe"], manques: ["Dengue"], commentaire: "Une hypothèse à discuter." },
    { critere: "examens", points: 20, maximum: 20, acquis: ["TDR"], manques: [], commentaire: "Examens complets." },
    { critere: "conduite", points: 10, maximum: 20, acquis: ["Traiter"], manques: ["Surveiller"], commentaire: "Une conduite oubliée." },
  ],
  points_retires: 5,
  aides_utilisees: 1,
  classement: "differentiel",
  reponse: { diagnostic: "Grippe", differentiels: ["Paludisme simple"], justification: "Fièvre brutale avec courbatures.", conduites: ["c1", "c3"], confiance: 4 },
  conduites_proposees: [
    { id: "c1", libelle: "Traiter", attendue: true },
    { id: "c2", libelle: "Surveiller", attendue: true },
    { id: "c3", libelle: "Attendre un mois", attendue: false },
  ],
  reference: {
    diagnostic: "Paludisme simple",
    differentiels: ["Grippe", "Dengue"],
    indices_cles: [
      { id: "i1", libelle: "TDR positif", poids: [{ hypothese: "Paludisme simple", valeur: 3 }, { hypothese: "Grippe", valeur: -2 }, { hypothese: "Dengue", valeur: -1 }] },
      { id: "i2", libelle: "Pas de toux", poids: [{ hypothese: "Paludisme simple", valeur: 0 }, { hypothese: "Grippe", valeur: -1 }] },
    ],
    signes_gravite: [],
    conduite_a_tenir: ["Traiter", "Surveiller"],
    explication: "Le TDR positif décide.",
    sources: [{ titre: "Guide du paludisme", organisme: "OMS", annee: "2024", lien: "https://www.who.int/" }],
    aides: ["a", "b", "c", "d"],
  },
  erreurs: [
    { type: "differentiel_oublie", detail: "À discuter aussi : Dengue." },
    { type: "signe_gravite_ignore", detail: "Convulsions non recherchées." },
  ],
  maitrises: [
    { competence: "raisonnement", avant: 0.58, apres: 0.23 },
    { competence: "interrogatoire", avant: 0.2, apres: 0.2 },
  ],
};
