from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import BeforeValidator
from sqlalchemy import select

from .. import schemas
from .. import services_comptes as services
from ..modeles import Compte
from ..securite import Admin, Bdd, Connecte, Porteur

routeur = APIRouter()


def _ou(defaut):
    """Comme dans la simulation, un paramètre vide (?page=) équivaut à un paramètre absent."""
    return BeforeValidator(lambda v: defaut if v == "" else v)


@routeur.post("/auth/login")
def connexion(bdd: Bdd, saisie: schemas.Connexion) -> schemas.SessionOuverte:
    return services.ouvrir_session(bdd, saisie)


@routeur.post("/auth/logout", status_code=204)
def deconnexion(bdd: Bdd, porteur: Porteur) -> None:
    services.fermer_session(bdd, porteur.credentials if porteur else None)


@routeur.get("/me", response_model=schemas.Utilisateur)
def moi(compte: Connecte):
    return compte


@routeur.get("/specialties")
def specialites(bdd: Bdd, compte: Connecte) -> list[schemas.Specialite]:
    return services.lister_specialites(bdd, compte)


@routeur.post("/specialties", status_code=201)
def ajouter_specialite(bdd: Bdd, admin: Admin, saisie: schemas.SaisieSpecialite) -> schemas.Specialite:
    return services.ajouter_specialite(bdd, admin, saisie)


@routeur.patch("/specialties/{id}")
def modifier_specialite(bdd: Bdd, admin: Admin, id: str, saisie: schemas.ModificationSpecialite) -> schemas.Specialite:
    return services.modifier_specialite(bdd, admin, id, saisie)


@routeur.get("/users", response_model=list[schemas.Utilisateur])
def comptes(bdd: Bdd, _: Admin):
    return bdd.scalars(select(Compte).order_by(Compte.identifiant_cle)).all()


@routeur.post("/users", status_code=201, response_model=schemas.Utilisateur)
def ajouter_compte(bdd: Bdd, admin: Admin, saisie: schemas.SaisieUtilisateur):
    return services.ajouter_utilisateur(bdd, admin, saisie)


@routeur.patch("/users/{id}", response_model=schemas.Utilisateur)
def modifier_compte(bdd: Bdd, admin: Admin, id: str, saisie: schemas.ModificationUtilisateur):
    return services.modifier_utilisateur(bdd, admin, id, saisie)


@routeur.get("/audit")
def audit(
    bdd: Bdd,
    _: Admin,
    action: Annotated[schemas.ActionAudit | None, _ou(None), Query()] = None,
    page: Annotated[int, _ou(1), Query(ge=1, le=2**53 - 1)] = 1,
    taille: Annotated[int, _ou(20), Query(ge=1, le=100)] = 20,
) -> schemas.PageAudit:
    return services.lire_audit(bdd, action, page, taille)
