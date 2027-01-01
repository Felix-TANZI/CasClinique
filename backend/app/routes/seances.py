"""Parcours de l'apprenant : progression, séance, bilan."""

import json
from copy import deepcopy
from functools import lru_cache
from typing import Annotated

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.orm.exc import StaleDataError

from .. import horloge, schemas
from ..amorce import FICHIER
from ..erreurs import ErreurMetier, conflit, interdit, introuvable
from ..modeles import Cas, Observation, Seance, Specialite, nouvel_id
from ..securite import Apprenant, Bdd
from ..sti import seances as deroulement
from ..sti.tuteur import choisir_cas
from ..texte import normaliser, uniques

routeur = APIRouter()

_CHAMPS_CAS = (
    "id code fictif statut specialite_id pathologie difficulte contenu conduites_leurres synonymes_diagnostic"
).split()


# --- Lecture et enregistrement ---------------------------------------------


def _vers_dict(s: Seance) -> dict:
    """Copie de travail : modifier l'état d'origine sur place empêcherait SQLAlchemy de voir le changement."""
    return {**deepcopy(s.etat), "id": s.id, "statut": s.statut, "cas": s.cas_fige, "bilan": s.bilan,
            "commencee_le": s.commencee_le, "terminee_le": s.terminee_le}


def _enregistrer(bdd: Session, s: Seance, seance: dict) -> None:
    s.statut = seance["statut"]
    s.etat = {c: seance[c] for c in s.etat}
    try:
        bdd.commit()
    except StaleDataError:
        bdd.rollback()
        raise conflit("action_simultanee",
                      "Une autre action vient de modifier cette séance. Rechargez-la, puis recommencez.") from None


def _seances(bdd: Session, compte_id: str) -> list[Seance]:
    return list(bdd.scalars(select(Seance).where(Seance.compte_id == compte_id).order_by(Seance.commencee_le)))


def _ouverte(bdd: Session, compte_id: str) -> Seance | None:
    return bdd.scalar(select(Seance).where(Seance.compte_id == compte_id, Seance.statut == "en_cours"))


def _observations(bdd: Session, compte_id: str) -> list[dict]:
    lignes = bdd.scalars(select(Observation).where(Observation.compte_id == compte_id).order_by(Observation.id))
    return [{"competence": o.competence, "pathologie": o.pathologie, "reussite": o.reussite} for o in lignes]


def _choisir(bdd: Session, compte_id: str) -> dict | None:
    requete = select(Cas).join(Specialite, Cas.specialite_id == Specialite.id)
    cas = bdd.scalars(requete.where(Cas.statut == "valide", Specialite.active))
    vus = bdd.scalars(select(Seance.cas_id).where(Seance.compte_id == compte_id).order_by(Seance.commencee_le.desc()))
    return choisir_cas([{c: getattr(x, c) for c in _CHAMPS_CAS} for x in cas], _observations(bdd, compte_id), list(vus))


@lru_cache
def _diagnostics_livres() -> tuple[str, ...]:
    return tuple(json.loads(FICHIER.read_text(encoding="utf-8"))["diagnostics"])


def _diagnostics(bdd: Session) -> list[str]:
    noms = list(_diagnostics_livres())
    for contenu in bdd.scalars(select(Cas.contenu).where(Cas.statut == "valide").order_by(Cas.code)):
        noms += [contenu["solution"]["diagnostic"], *contenu["solution"]["differentiels"]]
    return sorted(uniques(n.strip() for n in noms), key=lambda n: (normaliser(n), n))


def _ma_seance(id: str, bdd: Bdd, compte: Apprenant) -> Seance:
    """Dépendance : FastAPI l'exécute avant de valider le corps, un intrus reçoit donc 403 et non 422."""
    s = bdd.get(Seance, id)
    if not s:
        raise introuvable("Séance")
    if s.compte_id != compte.id:
        raise interdit("Cette séance appartient à un autre apprenant.")
    return s


MaSeance = Annotated[Seance, Depends(_ma_seance)]


# --- Routes ----------------------------------------------------------------


@routeur.get("/me/progress", response_model=schemas.Progression)
def progression(bdd: Bdd, compte: Apprenant):
    seances = [_vers_dict(s) for s in _seances(bdd, compte.id)]
    en_cours = next((s for s in seances if s["statut"] == "en_cours"), None)
    terminees = [s for s in seances if s["statut"] == "terminee"]
    choix = None if en_cours else _choisir(bdd, compte.id)
    specialites = {s.id: s.nom for s in bdd.scalars(select(Specialite))}
    return deroulement.progression(en_cours, terminees, _observations(bdd, compte.id), choix, specialites)


@routeur.get("/diagnostics", response_model=list[str])
def diagnostics(bdd: Bdd, _: Apprenant):
    return _diagnostics(bdd)


@routeur.post("/sessions", response_model=schemas.Seance, status_code=201)
def ouvrir(bdd: Bdd, compte: Apprenant, reponse: Response):
    compte_id = compte.id
    s = _ouverte(bdd, compte_id)
    if s:
        reponse.status_code = 200
        return deroulement.vue(_vers_dict(s))
    choix = _choisir(bdd, compte_id)
    if not choix:
        raise conflit("aucun_cas", "Aucun cas validé n'est disponible pour l'instant.")
    id, cas = nouvel_id(), choix["cas"]
    specialite = bdd.get_one(Specialite, cas["specialite_id"]).nom
    s = Seance(id=id, compte_id=compte_id, cas_id=cas["id"], statut="en_cours", commencee_le=horloge.maintenant(),
               cas_fige=cas, etat=deroulement.creer_etat(id, choix, specialite))
    bdd.add(s)
    try:
        bdd.commit()
    except IntegrityError:
        # Double clic : l'autre requête a déjà ouvert la séance, on la rend.
        bdd.rollback()
        s = _ouverte(bdd, compte_id)
        if not s:
            raise ErreurMetier(409, "action_simultanee", "La séance n'a pas pu être ouverte. Recommencez.") from None
        reponse.status_code = 200
    return deroulement.vue(_vers_dict(s))


@routeur.get("/sessions/{id}", response_model=schemas.Seance)
def lire(s: MaSeance):
    return deroulement.vue(_vers_dict(s))


@routeur.post("/sessions/{id}/actions", response_model=schemas.Seance)
def agir(s: MaSeance, action: schemas.ActionSeance, bdd: Bdd):
    seance = _vers_dict(s)
    deroulement.agir(seance, action.type, action.cible)
    _enregistrer(bdd, s, seance)
    return deroulement.vue(seance)


@routeur.post("/sessions/{id}/messages", response_model=schemas.Seance)
def dialoguer(s: MaSeance, saisie: schemas.SaisieMessage, bdd: Bdd):
    seance = _vers_dict(s)
    deroulement.dialoguer(seance, saisie.texte, _diagnostics(bdd))
    _enregistrer(bdd, s, seance)
    return deroulement.vue(seance)


@routeur.post("/sessions/{id}/hints", response_model=schemas.Seance)
def aider(s: MaSeance, bdd: Bdd):
    seance = _vers_dict(s)
    deroulement.aider(seance)
    _enregistrer(bdd, s, seance)
    return deroulement.vue(seance)


@routeur.post("/sessions/{id}/diagnosis", response_model=schemas.Bilan)
def conclure(s: MaSeance, saisie: schemas.SaisieDiagnostic, bdd: Bdd):
    seance = _vers_dict(s)
    s.bilan, nouvelles = deroulement.conclure(seance, saisie.model_dump(), _observations(bdd, s.compte_id))
    s.terminee_le = horloge.maintenant()
    bdd.add_all(Observation(compte_id=s.compte_id, seance_id=s.id, **o) for o in nouvelles)
    _enregistrer(bdd, s, seance)
    return s.bilan


@routeur.get("/sessions/{id}/report", response_model=schemas.Bilan)
def bilan(s: MaSeance):
    if not s.bilan:
        raise conflit("seance_en_cours", "Le bilan est disponible après la soumission du diagnostic.")
    return s.bilan
