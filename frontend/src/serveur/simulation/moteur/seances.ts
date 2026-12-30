import { randomUUID } from "node:crypto";
import type { ActionSeance, Aide, Bilan, Decouverte, Progression, SaisieDiagnostic, Seance, Utilisateur } from "@/contrats";
import { calculerBareme, classer, observer, PENALITE_AIDE } from "./bareme";
import { lireConstantes, lireExamenPhysique, repondre } from "./dialogue";
import { exigerProprietaire } from "./droits";
import { conflit, introuvable } from "./erreurs";
import { dateIso, type Etat, type SeanceInterne } from "./etat";
import { masquerDiagnostic } from "./masque";
import { identifiantNeutre, melanger } from "./melange";
import { choisirCas, COMPETENCES, mesurer } from "./tuteur";
import { cle, NON_DISPONIBLE, uniques } from "./texte";

const TYPES_AIDE: readonly Aide["type"][] = ["orientation", "focalisation", "interpretation", "explication"];

const nomSpecialite = (etat: Etat, id: string) => etat.specialites.find((s) => s.id === id)?.nom ?? id;
const seancesDe = (etat: Etat, u: Utilisateur) => etat.seances.filter((s) => s.utilisateur_id === u.id);
const observationsDe = (etat: Etat, u: Utilisateur) => etat.observations.filter((o) => o.utilisateur_id === u.id);

function choisirPour(etat: Etat, utilisateur: Utilisateur) {
  const actives = new Set(etat.specialites.filter((s) => s.active).map((s) => s.id));
  const vus = seancesDe(etat, utilisateur).map((s) => s.cas.id).reverse();
  return choisirCas(etat.cas.filter((c) => actives.has(c.specialite_id)), observationsDe(etat, utilisateur), vus);
}

function creerSeance(etat: Etat, utilisateur: Utilisateur): SeanceInterne {
  const choix = choisirPour(etat, utilisateur);
  if (!choix) throw conflit("aucun_cas", "Aucun cas validé n'est disponible pour l'instant.");
  const id = randomUUID();
  const cas = structuredClone(choix.cas);
  const { constantes, examen_physique, examens_complementaires, solution } = cas.contenu;
  const attendues = uniques(solution.conduite_a_tenir);
  const conduites = uniques([...attendues, ...cas.conduites_leurres]).map((libelle) => ({
    id: identifiantNeutre(id, "c", libelle),
    libelle: masquerDiagnostic(libelle, cas),
    attendue: attendues.includes(libelle),
  }));
  const physiques = [
    ...(constantes.length > 0 ? [{ nom: "Constantes", rang: null as number | null }] : []),
    ...examen_physique.map((e, rang) => ({ nom: e.nom, rang: rang as number | null })),
  ];
  return {
    id,
    utilisateur_id: utilisateur.id,
    statut: "en_cours",
    cas,
    specialite: nomSpecialite(etat, cas.specialite_id),
    raison: choix.raison,
    competence_ciblee: choix.competence,
    commencee_le: dateIso(etat),
    terminee_le: null,
    decouvertes: [],
    messages: [],
    examens_physiques: physiques.map((p) => ({ ...p, id: identifiantNeutre(id, "p", `${p.rang}-${p.nom}`), demande: false })),
    examens: melanger(id, examens_complementaires, (e) => `${e.id}-${e.nom}`, (e) => e.pertinence === "indispensable").map((e) => ({
      id: identifiantNeutre(id, "e", e.id),
      nom: e.nom,
      source_id: e.id,
      demande: false,
    })),
    conduites: melanger(id, conduites, (c) => c.libelle, (c) => c.attendue),
    hypotheses: [],
    hypotheses_emises: [],
    erreurs_vues: [],
    erreurs_depuis_aide: 0,
    aides: [],
    bilan: null,
  };
}

/** Construit champ par champ : rien du cas complet ne peut passer par inadvertance. */
export function vueSeance(s: SeanceInterne): Seance {
  return {
    id: s.id,
    statut: s.statut,
    cas: {
      code: s.cas.code,
      fictif: s.cas.fictif,
      specialite: s.specialite,
      difficulte: s.cas.difficulte,
      motif: masquerDiagnostic(s.cas.contenu.motif, s.cas),
    },
    raison_du_choix: s.raison,
    commencee_le: s.commencee_le,
    decouvertes: s.decouvertes,
    messages: s.messages,
    examens_physiques: s.examens_physiques.map(({ id, nom, demande }) => ({ id, nom, demande })),
    examens: s.examens.map(({ id, nom, demande }) => ({ id, nom, demande })),
    conduites_proposees: s.conduites.map(({ id, libelle }) => ({ id, libelle })),
    hypotheses: s.hypotheses,
    aides: s.aides,
    points_retires: s.aides.length * PENALITE_AIDE,
    aide_suggeree: s.statut === "en_cours" && s.aides.length < 4 && s.erreurs_depuis_aide >= 2,
  };
}

export function ouvrirSeance(etat: Etat, utilisateur: Utilisateur): { seance: Seance; nouvelle: boolean } {
  const enCours = seancesDe(etat, utilisateur).find((s) => s.statut === "en_cours");
  if (enCours) return { seance: vueSeance(enCours), nouvelle: false };
  const seance = creerSeance(etat, utilisateur);
  etat.seances.push(seance);
  return { seance: vueSeance(seance), nouvelle: true };
}

export function trouverSeance(etat: Etat, utilisateur: Utilisateur, id: string): SeanceInterne {
  const seance = etat.seances.find((s) => s.id === id);
  if (!seance) throw introuvable("Séance");
  exigerProprietaire(utilisateur, seance);
  return seance;
}

function exigerOuverte(seance: SeanceInterne): void {
  if (seance.statut === "terminee") throw conflit("seance_terminee", "Cette séance est terminée. Consultez son bilan.");
}

function ajouterDecouvertes(seance: SeanceInterne, nouvelles: readonly Decouverte[]): void {
  for (const d of nouvelles) if (!seance.decouvertes.some((x) => x.id === d.id)) seance.decouvertes.push(d);
}

/** Une même erreur n'est comptée qu'une fois, même répétée. */
function noterErreur(seance: SeanceInterne, erreur: string): void {
  if (seance.erreurs_vues.includes(erreur)) return;
  seance.erreurs_vues.push(erreur);
  seance.erreurs_depuis_aide += 1;
}

export function agir(seance: SeanceInterne, action: ActionSeance): Seance {
  exigerOuverte(seance);
  switch (action.type) {
    case "examen_physique": {
      const element = seance.examens_physiques.find((e) => e.id === action.cible);
      if (!element) throw introuvable("Élément d'examen physique");
      element.demande = true;
      ajouterDecouvertes(seance, element.rang === null ? lireConstantes(seance.cas) : [lireExamenPhysique(seance.cas, element.rang)]);
      break;
    }
    case "examen": {
      const element = seance.examens.find((e) => e.id === action.cible);
      const examen = seance.cas.contenu.examens_complementaires.find((e) => e.id === element?.source_id);
      if (!element || !examen) throw introuvable("Examen");
      element.demande = true;
      ajouterDecouvertes(seance, [
        {
          id: element.id,
          rubrique: "examens_complementaires",
          libelle: examen.nom,
          valeur: examen.resultat ?? NON_DISPONIBLE,
          disponible: examen.resultat !== null,
        },
      ]);
      if (examen.pertinence === "inutile") noterErreur(seance, `examen:${examen.id}`);
      break;
    }
    case "ajouter_hypothese": {
      const nom = action.cible;
      if (seance.hypotheses.some((h) => cle(h) === cle(nom))) break;
      if (seance.hypotheses.length >= 12) throw conflit("trop_d_hypotheses", "Douze hypothèses au maximum : retirez-en une.");
      seance.hypotheses.push(nom);
      seance.hypotheses_emises = uniques([...seance.hypotheses_emises, nom]);
      if (classer(nom, seance.cas) === "faux") noterErreur(seance, `hypothese:${cle(nom)}`);
      break;
    }
    case "retirer_hypothese":
      seance.hypotheses = seance.hypotheses.filter((h) => cle(h) !== cle(action.cible));
      break;
  }
  return vueSeance(seance);
}

export function dialoguer(etat: Etat, seance: SeanceInterne, texte: string): Seance {
  exigerOuverte(seance);
  const reponse = repondre(seance.cas, texte, etat.diagnostics);
  seance.messages.push(
    { id: randomUUID(), auteur: "apprenant", texte, disponible: true },
    { id: randomUUID(), ...reponse.message },
  );
  ajouterDecouvertes(seance, reponse.decouvertes);
  for (const e of seance.examens_physiques) {
    if (e.rang === null ? reponse.constantes : reponse.examens_physiques.includes(e.rang)) e.demande = true;
  }
  return vueSeance(seance);
}

export function aider(seance: SeanceInterne): Seance {
  exigerOuverte(seance);
  const agi =
    seance.messages.length > 0 ||
    seance.hypotheses_emises.length > 0 ||
    [...seance.examens, ...seance.examens_physiques].some((e) => e.demande);
  if (!agi) {
    throw conflit("aide_trop_tot", "Posez une question, demandez un examen ou proposez une hypothèse avant de demander une aide.");
  }
  const rang = seance.aides.length;
  const type = TYPES_AIDE[rang];
  const texte = seance.cas.contenu.solution.aides[rang];
  if (!type || texte === undefined) throw conflit("aides_epuisees", "Les quatre aides de ce cas ont déjà été données.");
  seance.aides.push({ niveau: rang + 1, type, texte });
  seance.erreurs_depuis_aide = 0;
  return vueSeance(seance);
}

export function conclure(etat: Etat, utilisateur: Utilisateur, seance: SeanceInterne, reponse: SaisieDiagnostic): Bilan {
  exigerOuverte(seance);
  const resultat = calculerBareme(seance, reponse);
  const maitrises = () => COMPETENCES.map((c) => mesurer(observationsDe(etat, utilisateur), c).maitrise);
  const avant = maitrises();
  for (const o of observer(seance, resultat.bareme)) {
    etat.observations.push({ ...o, utilisateur_id: utilisateur.id, seance_id: seance.id, pathologie: seance.cas.pathologie });
  }
  const apres = maitrises();
  seance.bilan = {
    seance_id: seance.id,
    cas_code: seance.cas.code,
    fictif: seance.cas.fictif,
    motif: seance.cas.contenu.motif,
    ...resultat,
    aides_utilisees: seance.aides.length,
    reponse,
    conduites_proposees: seance.conduites,
    reference: seance.cas.contenu.solution,
    maitrises: COMPETENCES.map((competence, i) => ({ competence, avant: avant[i] ?? 0, apres: apres[i] ?? 0 })),
  };
  seance.statut = "terminee";
  seance.terminee_le = dateIso(etat);
  return seance.bilan;
}

export function lireBilan(seance: SeanceInterne): Bilan {
  if (!seance.bilan) throw conflit("seance_en_cours", "Le bilan est disponible après la soumission du diagnostic.");
  return seance.bilan;
}

export function progression(etat: Etat, utilisateur: Utilisateur): Progression {
  const observations = observationsDe(etat, utilisateur);
  const terminees = seancesDe(etat, utilisateur).filter((s) => s.bilan && s.terminee_le);
  const enCours = seancesDe(etat, utilisateur).find((s) => s.statut === "en_cours");
  // Une séance ouverte sera reprise : c'est donc elle qui est recommandée.
  const choix = enCours
    ? { cas: enCours.cas, competence: enCours.competence_ciblee, raison: enCours.raison }
    : choisirPour(etat, utilisateur);
  const pathologies = [...new Set(observations.map((o) => o.pathologie))];
  const erreurs = new Map<Progression["erreurs"][number]["type"], number>();
  for (const e of terminees.flatMap((s) => s.bilan?.erreurs ?? [])) erreurs.set(e.type, (erreurs.get(e.type) ?? 0) + 1);

  return {
    recommandation: choix && {
      specialite: nomSpecialite(etat, choix.cas.specialite_id),
      motif: masquerDiagnostic(choix.cas.contenu.motif, choix.cas),
      difficulte: choix.cas.difficulte,
      competence_ciblee: choix.competence,
      raison: choix.raison,
    },
    seance_en_cours: enCours?.id ?? null,
    competences: COMPETENCES.map((competence) => ({ competence, ...mesurer(observations, competence) })),
    maitrises: pathologies.flatMap((pathologie) =>
      COMPETENCES.map((competence) => ({ competence, pathologie, ...mesurer(observations, competence, pathologie) })),
    ),
    erreurs: [...erreurs].map(([type, nombre]) => ({ type, nombre })).sort((a, b) => b.nombre - a.nombre),
    historique: terminees
      .map((s) => ({
        seance_id: s.id,
        cas_code: s.cas.code,
        specialite: s.specialite,
        pathologie: s.cas.pathologie,
        difficulte: s.cas.difficulte,
        score: s.bilan?.score ?? 0,
        terminee_le: s.terminee_le ?? s.commencee_le,
      }))
      .reverse(),
  };
}
