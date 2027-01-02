"""Contrats de l'API. Miroir exact de frontend/src/contrats/index.ts : mêmes noms, mêmes bornes."""

from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, PlainSerializer, StringConstraints, model_validator

from .horloge import iso

DateIso = Annotated[datetime, PlainSerializer(iso, return_type=str)]
Texte = str | None


def Saisi(mini: int = 0, maxi: int | None = None):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=mini, max_length=maxi)]


Role = Literal["apprenant", "expert", "administrateur"]
Competence = Literal["interrogatoire", "examen_physique", "choix_examens", "raisonnement", "conduite"]
Palier = Literal["non_evalue", "a_travailler", "en_cours", "acquis"]
Difficulte = Literal[1, 2, 3]
Rubrique = Literal[
    "donnees_personnelles", "motif", "symptomes", "antecedents_familiaux", "antecedents_medicaux",
    "traitement_en_cours", "mode_de_vie", "constantes", "examen_physique", "examens_complementaires",
]
StatutCas = Literal["brouillon", "a_verifier", "valide", "rejete"]
Maitrise = Annotated[float, Field(ge=0, le=1)]


class Modele(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    @model_validator(mode="before")
    @classmethod
    def _sans_caractere_nul(cls, donnees: Any):
        # PostgreSQL refuse ce caractère dans un texte : sans ce contrôle, l'enregistrement échouerait.
        if isinstance(donnees, dict):
            for v in donnees.values():
                if any(isinstance(x, str) and "\0" in x for x in (v if isinstance(v, list) else (v,))):
                    raise ValueError("Caractère non autorisé dans le texte.")
        return donnees


# --- Comptes ---------------------------------------------------------------


class Utilisateur(Modele):
    id: str
    identifiant: str
    nom_affiche: str
    role: Role
    specialite_id: Texte
    actif: bool
    derniere_connexion: DateIso | None


class SessionOuverte(Modele):
    jeton: str
    expire_le: DateIso
    utilisateur: Utilisateur


class Connexion(Modele):
    identifiant: Saisi(1, 80)
    mot_de_passe: Annotated[str, Field(min_length=1, max_length=200)]


class SaisieUtilisateur(Modele):
    identifiant: Saisi(3, 80)
    nom_affiche: Saisi(2, 80)
    role: Role
    specialite_id: Texte
    mot_de_passe: Annotated[str, Field(min_length=12, max_length=200)]


class ModificationUtilisateur(Modele):
    """Utiliser model_fields_set pour distinguer un champ absent d'un champ nul."""

    nom_affiche: Saisi(2, 80) | None = None
    role: Role | None = None
    specialite_id: Texte = None
    actif: bool | None = None


class Specialite(Modele):
    id: str
    nom: str
    pathologies: list[str]
    nombre_cas: int
    active: bool


class SaisieSpecialite(Modele):
    nom: Saisi(3, 60)
    pathologies: Annotated[list[Saisi(2, 80)], Field(max_length=50)]


class ModificationSpecialite(Modele):
    nom: Saisi(3, 60) | None = None
    pathologies: Annotated[list[Saisi(2, 80)], Field(max_length=50)] | None = None
    active: bool | None = None


# --- Cas clinique ----------------------------------------------------------


class Symptome(Modele):
    nom: str
    localisation: Texte
    debut: Texte
    frequence: Texte
    duree: Texte
    evolution: Texte
    activite_declenchante: Texte
    degre: Texte


class ExamenComplementaire(Modele):
    id: str
    nom: str
    resultat: Texte
    anatomie: Texte
    pertinence: Literal["indispensable", "pertinent", "inutile"]


def _lien(valeur: str) -> str:
    if not valeur.startswith(("http://", "https://")):
        raise ValueError("le lien doit commencer par http:// ou https://.")
    return valeur


class Source(Modele):
    titre: str
    organisme: str
    annee: str
    lien: Annotated[str, AfterValidator(_lien)]


class Poids(Modele):
    hypothese: str
    valeur: Annotated[int, Field(ge=-3, le=3)]


class IndiceCle(Modele):
    id: str
    libelle: str
    poids: list[Poids]


class Solution(Modele):
    diagnostic: str
    differentiels: list[str]
    indices_cles: list[IndiceCle]
    signes_gravite: list[str]
    conduite_a_tenir: list[str]
    explication: str
    sources: list[Source]
    aides: Annotated[list[str], Field(min_length=4, max_length=4)]


class DonneesPersonnelles(Modele):
    age: Texte
    sexe: Texte
    etat_civil: Texte
    profession: Texte
    nombre_enfants: Texte
    groupe_sanguin: Texte


class Allergie(Modele):
    manifestation: Texte
    declencheur: Texte


class Maladie(Modele):
    nom: str
    periode: Texte
    observation: Texte
    traitement: Texte
    traitement_duree: Texte
    traitement_posologie: Texte


class Chirurgie(Modele):
    nom: str
    date: Texte


class Obstetricaux(Modele):
    nombre_grossesses: Texte
    date: Texte


class AntecedentsMedicaux(Modele):
    allergies: list[Allergie]
    maladies: list[Maladie]
    chirurgies: list[Chirurgie]
    obstetricaux: Obstetricaux | None


class Traitement(Modele):
    nom: str
    mode_transmission: Texte
    debut: Texte
    observation: Texte
    efficacite: Texte


class Voyage(Modele):
    lieu: str
    frequence: Texte
    duree: Texte


class Activite(Modele):
    nom: str
    frequence: Texte


class Addiction(Modele):
    nom: str
    frequence: Texte
    duree: Texte


class ModeDeVie(Modele):
    qualite_eau: Texte
    moustiquaire: Texte
    animal_compagnie: Texte
    voyages: list[Voyage]
    activites_physiques: list[Activite]
    addictions: list[Addiction]


class Constante(Modele):
    nom: str
    valeur: str
    unite: Texte


class ExamenPhysique(Modele):
    nom: str
    resultat: Texte


class ContenuCas(Modele):
    motif: Saisi(1)
    donnees_personnelles: DonneesPersonnelles
    symptomes: list[Symptome]
    antecedents_familiaux: Texte
    antecedents_medicaux: AntecedentsMedicaux
    traitements_en_cours: list[Traitement]
    mode_de_vie: ModeDeVie
    constantes: list[Constante]
    examen_physique: list[ExamenPhysique]
    examens_complementaires: list[ExamenComplementaire]
    solution: Solution


class Provenance(Modele):
    champ: str
    statut: Literal["present", "absent", "ajoute"]
    auteur: Texte
    source: Texte


class ChampSuspect(Modele):
    id: str
    champ: str
    extrait: str
    raison: str
    traite: bool


class CasResume(Modele):
    id: str
    code: str
    fictif: bool
    statut: StatutCas
    specialite_id: str
    pathologie: str
    difficulte: Difficulte
    motif: str
    champs_suspects_restants: int
    rubriques_manquantes: list[Rubrique]
    modifie_le: DateIso


class VersionCas(Modele):
    version: int
    date: DateIso
    auteur: str
    action: Literal["creation", "correction", "validation", "rejet"]
    commentaire: Texte


class CasDetail(CasResume):
    version: int
    contenu: ContenuCas
    provenance: list[Provenance]
    champs_suspects: list[ChampSuspect]
    historique: list[VersionCas]
    # Ajouts au contrat du frontend (ignorés par lui tant qu'il ne les déclare pas).
    conduites_leurres: list[str]
    synonymes_diagnostic: list[str]


class FiltreCas(Modele):
    recherche: Annotated[str, Field(max_length=100)] | None = None
    specialite_id: str | None = None
    pathologie: str | None = None
    difficulte: Annotated[int, Field(ge=1, le=3)] | None = None
    statut: StatutCas | None = None
    anonymise: Literal["oui"] | None = None  # Écarte les cas dont un champ suspect reste à traiter.
    tri: Literal["modifie_le", "pathologie", "difficulte", "code"] = "modifie_le"
    ordre: Literal["asc", "desc"] = "desc"
    page: Annotated[int, Field(ge=1)] = 1
    taille: Annotated[int, Field(ge=1, le=100)] = 20


class PageCas(Modele):
    elements: list[CasResume]
    total: int
    page: int


class CorrectionCas(Modele):
    version: int
    pathologie: Annotated[str, Field(min_length=1, max_length=120)]
    difficulte: Difficulte
    contenu: ContenuCas
    provenance: list[Provenance]
    champs_suspects_traites: list[str]
    commentaire: Annotated[str, Field(max_length=500)] | None
    # Facultatifs : None signifie « inchangé ».
    conduites_leurres: Annotated[list[Saisi(2, 500)], Field(max_length=20)] | None = None
    synonymes_diagnostic: Annotated[list[Saisi(2, 200)], Field(max_length=30)] | None = None


class DecisionCas(Modele):
    version: int
    decision: Literal["valide", "rejete"]
    commentaire: Saisi(0, 500) | None

    @model_validator(mode="after")
    def _motif(self):
        if self.decision == "rejete" and not self.commentaire:
            raise ValueError("Indiquez le motif du rejet.")
        return self


StatutIncoherence = Literal["signalee", "transmise", "traitee"]


class SaisieIncoherence(Modele):
    champ: Annotated[str, Field(min_length=1, max_length=200)]
    description: Saisi(10, 1000)


class EtapeIncoherence(Modele):
    statut: StatutIncoherence
    date: DateIso


class Incoherence(SaisieIncoherence):
    id: str
    cas_id: str
    cas_code: str
    statut: StatutIncoherence
    auteur: str
    etapes: list[EtapeIncoherence]
    reponse: Texte


# --- Séance ----------------------------------------------------------------


class Decouverte(Modele):
    id: str
    rubrique: Rubrique
    libelle: str
    valeur: str
    disponible: bool


class MessageDialogue(Modele):
    id: str
    auteur: Literal["apprenant", "patient", "tuteur"]
    texte: str
    disponible: bool


class Aide(Modele):
    niveau: Annotated[int, Field(ge=1, le=4)]
    type: Literal["orientation", "focalisation", "interpretation", "explication"]
    texte: str


class CasVu(Modele):
    code: str
    fictif: bool
    specialite: str
    difficulte: Difficulte
    motif: str


class Demandable(Modele):
    id: str
    nom: str
    demande: bool


class Conduite(Modele):
    id: str
    libelle: str


class Seance(Modele):
    """Vue de l'apprenant : ni pathologie, ni pertinence des examens, ni solution."""

    id: str
    statut: Literal["en_cours", "terminee"]
    cas: CasVu
    raison_du_choix: str
    commencee_le: DateIso
    decouvertes: list[Decouverte]
    messages: list[MessageDialogue]
    examens_physiques: list[Demandable]
    examens: list[Demandable]
    conduites_proposees: list[Conduite]
    hypotheses: list[str]
    aides: list[Aide]
    points_retires: int
    aide_suggeree: bool


class _Demande(Modele):
    type: Literal["examen_physique", "examen", "retirer_hypothese"]
    cible: str


class _Hypothese(Modele):
    type: Literal["ajouter_hypothese"]
    cible: Saisi(2, 120)


ActionSeance = Annotated[_Demande | _Hypothese, Field(discriminator="type")]


class SaisieMessage(Modele):
    texte: Saisi(2, 300)


class SaisieDiagnostic(Modele):
    diagnostic: Saisi(2, 120)
    differentiels: Annotated[list[Saisi(2, 120)], Field(max_length=6)]
    justification: Saisi(20, 2000)
    conduites: Annotated[list[str], Field(min_length=1)]
    confiance: Annotated[int, Field(ge=1, le=4)]


ErreurTypique = Literal["conclusion_prematuree", "differentiel_oublie", "examen_inutile", "signe_gravite_ignore"]


class LigneBareme(Modele):
    critere: Literal["diagnostic", "differentiels", "examens", "conduite"]
    points: float
    maximum: float
    acquis: list[str]
    manques: list[str]
    commentaire: str


class ConduiteCorrigee(Conduite):
    attendue: bool


class ErreurRelevee(Modele):
    type: ErreurTypique
    detail: str


class EvolutionMaitrise(Modele):
    competence: Competence
    avant: Maitrise
    apres: Maitrise


class Bilan(Modele):
    seance_id: str
    cas_code: str
    fictif: bool
    motif: str
    score: Annotated[float, Field(ge=0, le=100)]
    bareme: list[LigneBareme]
    points_retires: int
    aides_utilisees: int
    classement: Literal["exact", "differentiel", "faux"]
    reponse: SaisieDiagnostic
    conduites_proposees: list[ConduiteCorrigee]
    reference: Solution
    erreurs: list[ErreurRelevee]
    maitrises: list[EvolutionMaitrise]
    # Ajout : ce que les règles pondérées du module expert disent des hypothèses, preuves à l'appui.
    analyse: list[dict[str, Any]] = []


class Recommandation(Modele):
    specialite: str
    motif: str
    difficulte: Difficulte
    competence_ciblee: Competence
    raison: str


class MesureCompetence(Modele):
    competence: Competence
    maitrise: Maitrise
    palier: Palier
    observations: int


class MesurePathologie(MesureCompetence):
    pathologie: str


class CompteErreur(Modele):
    type: ErreurTypique
    nombre: int


class SeancePassee(Modele):
    seance_id: str
    cas_code: str
    specialite: str
    pathologie: str
    difficulte: Difficulte
    score: float
    terminee_le: DateIso


class Progression(Modele):
    recommandation: Recommandation | None
    seance_en_cours: Texte
    competences: list[MesureCompetence]
    maitrises: list[MesurePathologie]
    erreurs: list[CompteErreur]
    historique: list[SeancePassee]


# --- Administration --------------------------------------------------------


class ErreurExtraction(Modele):
    code: str
    message: str


class Extraction(Modele):
    id: str
    statut: Literal["en_cours", "reussie", "partielle", "echouee"]
    lancee_le: DateIso
    terminee_le: DateIso | None
    auteur: str
    consultations_lues: int
    cas_crees: int
    doublons_ignores: int
    champs_suspects: int
    erreurs: list[ErreurExtraction]


ActionAudit = Literal[
    "connexion", "extraction", "correction", "validation", "rejet", "retour", "export", "compte", "specialite"
]


class EvenementAudit(Modele):
    id: str
    date: DateIso
    acteur: str
    role: Literal["apprenant", "expert", "administrateur", "agent"]
    action: ActionAudit
    cible: str
    resultat: Literal["succes", "refus", "echec"]


class PageAudit(Modele):
    elements: list[EvenementAudit]
    total: int
    page: int
