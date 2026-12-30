import { constante, construireCas, maladie, NEGATIF, symptome, traitement } from "./outils";

const ARRET = "Arrêté depuis 3 semaines ; accès irrégulier aux médicaments";

export const cas = construireCas({
  code: "CAR-003",
  statut: "a_verifier",
  specialite_id: "cardiologie",
  pathologie: "Urgence hypertensive",
  difficulte: 3,
  dossier: {
    motif: "Céphalées intenses, vision trouble, puis confusion et convulsion",
    donnees_personnelles: {
      age: "40-49 ans",
      sexe: "Féminin",
      etat_civil: null,
      profession: null,
      nombre_enfants: null,
      groupe_sanguin: null,
    },
    symptomes: [
      symptome("Céphalées", "toute la tête", "il y a 2 jours", "continues", "2 jours", "aggravation progressive", "aucune", "sévère"),
      symptome("Vision trouble", "deux yeux", "il y a 1 jour", "continue", "1 jour", "aggravation", "aucune", "modéré"),
      symptome("Vomissements", "abdomen", "il y a 1 jour", "3 épisodes", "brefs", "stable", "aucune", "modéré"),
      symptome("Somnolence, confusion", "général", "il y a 6 h", "continue", "6 h", "aggravation", "aucune", "sévère"),
      symptome("Convulsion généralisée", "corps entier", "il y a 1 h", "1 épisode", "2 min", "résolue", "aucune", "sévère"),
    ],
    antecedents_familiaux: null,
    antecedents_medicaux: {
      allergies: [],
      maladies: [
        maladie("Hypertension artérielle", "connue depuis 6 ans", null),
        maladie("Pas d'épilepsie", null, NEGATIF),
        maladie("Pas d'asthme", null, NEGATIF),
      ],
      chirurgies: [],
      obstetricaux: null,
    },
    traitements_en_cours: [
      traitement("Amlodipine", null, ARRET),
      traitement("Hydrochlorothiazide", null, ARRET),
      traitement("Ni corticoïde ni anti-inflammatoire", null, NEGATIF),
    ],
    mode_de_vie: {
      qualite_eau: "Eau du robinet",
      moustiquaire: "Utilisée",
      animal_compagnie: null,
      voyages: [],
      activites_physiques: [],
      addictions: [],
    },
    constantes: [
      constante("Température", "37,1", "°C"),
      constante("Fréquence cardiaque", "88", "/min"),
      constante("Tension artérielle (aux deux bras, confirmée deux fois)", "232/138", "mmHg"),
      constante("Tension moyenne calculée", "169", "mmHg"),
      constante("Fréquence respiratoire", "18", "/min"),
      constante("SpO2", "97", "%"),
      constante("Poids", "76", "kg"),
    ],
    examen_physique: [
      { nom: "Conscience", resultat: "Somnolente, désorientée, Glasgow 13/15" },
      { nom: "Neurologique", resultat: "Pas de déficit moteur, visage symétrique, nuque souple" },
      { nom: "Fond d'œil", resultat: "Hémorragies, nodules cotonneux, œdème papillaire des deux côtés" },
      { nom: "Cœur, poumons", resultat: "Pas de souffle, pas de crépitants" },
      { nom: "Pouls", resultat: "Symétriques" },
    ],
  },
  examens: [
    { nom: "Scanner cérébral sans injection", resultat: "Ni hémorragie ni infarctus ; hypodensités postérieures symétriques", anatomie: "système nerveux", pertinence: "indispensable", appui: ["S20", "S21"] },
    { nom: "Glycémie au doigt", resultat: "5,9 mmol/L", anatomie: "sang", pertinence: "indispensable", appui: [] },
    { nom: "ECG", resultat: "Hypertrophie ventriculaire gauche, pas d'ischémie", anatomie: "cœur", pertinence: "indispensable", appui: ["S20", "S21"] },
    { nom: "Créatinine, ionogramme", resultat: "Créatinine 168 µmol/L ; K 3,3 mmol/L", anatomie: "rein, sang", pertinence: "indispensable", appui: ["S20", "S21"] },
    { nom: "Analyse d'urines", resultat: "Protéines ++, quelques globules rouges", anatomie: "rein", pertinence: "indispensable", appui: ["S20", "S21"] },
    { nom: "Hémogramme, frottis (schizocytes)", resultat: "Plaquettes 190 000/µL, pas de schizocyte", anatomie: "sang", pertinence: "pertinent", appui: ["S21"] },
    { nom: "Test de grossesse", resultat: "Négatif", anatomie: "urines", pertinence: "pertinent", appui: ["S20", "S21"] },
    { nom: "Sérodiagnostic de Widal", resultat: null, anatomie: "sang", pertinence: "inutile", appui: [] },
    { nom: "Épreuve d'effort", resultat: null, anatomie: "cœur", pertinence: "inutile", appui: [] },
  ],
  solution: {
    diagnostic: { texte: "Encéphalopathie hypertensive", appui: [] },
    differentiels: {
      noms: [
        "AVC ischémique",
        "Hémorragie intracérébrale",
        "Hémorragie sous-arachnoïdienne",
        "Crise hypertensive simple",
      ],
      appui: [],
    },
    indices: [
      { libelle: "232/138 mmHg et souffrance d'organes", poids: [3, 0, 1, 0, -3], appui: ["S20", "S22"] },
      { libelle: "Confusion et convulsion sans déficit focal", poids: [2, -2, -2, 0, -3], appui: ["S21", "S22"] },
      { libelle: "Installation progressive en 2 jours", poids: [1, -2, -2, -3, 0], appui: ["S23", "S24", "S25"] },
      { libelle: "Hémorragies et œdème papillaire au fond d'œil", poids: [2, 0, 0, 0, -3], appui: ["S20", "S21"] },
      { libelle: "Scanner sans hémorragie", poids: [1, 0, -3, -2, 0], appui: ["S24", "S25"] },
      { libelle: "Protéinurie et créatinine élevée", poids: [1, 0, 0, 0, -2], appui: ["S20", "S21"] },
      { libelle: "Arrêt du traitement depuis 3 semaines", poids: [1, 0, 1, 0, 1], appui: ["S21"] },
    ],
    signes_gravite: {
      liste: [
        "Obnubilation",
        "Convulsion",
        "Vomissements avec céphalées intenses",
        "Atteinte rénale et rétinienne",
      ],
      appui: ["S20", "S22"],
    },
    conduite: [
      { texte: "Soins intensifs, surveillance continue, voie veineuse.", appui: ["S21", "S22"] },
      { texte: "Labétalol intraveineux (pas d'asthme ici) : 20 mg en au moins 1 min, à renouveler après 10 min si besoin, puis 40 mg toutes les 10 min jusqu'à l'objectif, 300 mg au maximum. Autre premier choix : nicardipine.", appui: ["S22", "S21"] },
      { texte: "Objectif de baisse : les deux sources lues diffèrent sur le rythme. MSF : baisse de 10 à 15 % la première heure, pas plus de 25 % en 24 h. ESC : baisse immédiate de 20 à 25 % de la tension moyenne, soit ici environ 127 à 135 mmHg. Suivre le protocole du service.", appui: ["S22", "S21"] },
      { texte: "Pas de nifédipine à courte durée d'action : chute trop rapide. Une baisse excessive est associée à des AVC et des décès.", appui: ["S21"] },
      { texte: "Traiter une nouvelle convulsion ; surveiller potassium et fonction rénale.", appui: [] },
      { texte: "Ensuite : reprise d'un traitement oral, recherche d'une cause rénale ou rénovasculaire, travail sur l'accès aux médicaments et l'observance.", appui: ["S21"] },
    ],
    explication: {
      texte:
        "Urgence hypertensive avec encéphalopathie hypertensive (rétinopathie sévère et atteinte rénale associées). Ce n'est pas le chiffre qui fait l'urgence, c'est la souffrance des organes. Les troubles diffus de la conscience sans déficit focal évoquent une encéphalopathie ; un déficit focal ferait chercher un AVC ou une hémorragie. Le diagnostic se retient après exclusion d'une autre explication, d'où le scanner. La distinction change tout : en cas d'AVC, on ne baisse généralement pas la tension aussi vite.",
      appui: ["S20", "S21", "S22"],
    },
    aides: [
      "Le chiffre de tension est très élevé. Est-ce lui, ou ce qu'il provoque, qui fait l'urgence ?",
      "Cherchez les organes qui souffrent : cerveau, œil, rein, cœur. Et demandez quand le traitement a été pris pour la dernière fois.",
      "La confusion est diffuse, sans paralysie, et s'est installée en deux jours. Quel examen permet d'écarter un saignement avant d'agir sur la tension ?",
      "Le diagnostic retenu est une encéphalopathie hypertensive, dans le cadre d'une urgence hypertensive. Le scanner n'explique pas le tableau par un saignement ou un infarctus ; l'œil et le rein souffrent aussi. La pression a dépassé ce que les vaisseaux du cerveau savent réguler : il faut la baisser vite, mais de façon contrôlée.",
    ],
    sources: ["S20", "S21", "S22", "S23", "S24", "S25"],
  },
  historique: [
    { date: "2026-12-15T10:00:00.000Z", auteur: "Équipe pédagogique", action: "creation", commentaire: "Cas fictif rédigé pour la démonstration." },
    { date: "2026-12-22T09:35:00.000Z", auteur: "Équipe pédagogique", action: "correction", commentaire: "À trancher : rythme de baisse de la tension (MSF et ESC diffèrent) et hypodensités au scanner, que l'ESC décrit surtout en IRM." },
  ],
  conduites_leurres: [
    "Ramener la tension à la normale dans la première heure.",
    "Reprendre le traitement oral à domicile et revoir la patiente en consultation.",
    "Baisser la tension sans faire de scanner cérébral.",
    "Demander une épreuve d'effort pour évaluer le cœur.",
  ],
  synonymes_diagnostic: [
    "Urgence hypertensive avec encéphalopathie hypertensive",
    "Urgence hypertensive",
    "Encéphalopathie hypertensive aiguë",
  ],
});
