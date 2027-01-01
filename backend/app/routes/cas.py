from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Request, Response
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, TypeAdapter, ValidationError

from .. import horloge, schemas
from .. import services_cas as services
from ..audit import journaliser
from ..export import vers_csv
from ..modeles import Cas
from ..securite import Bdd, Expert, Lecteur

routeur = APIRouter(tags=["cas"])
_CasDetails = TypeAdapter(list[schemas.CasDetail])


class FormatExport(BaseModel):
    format: Literal["json", "csv"]


# Les droits sont contrôlés dans des dépendances : FastAPI les résout avant de juger le corps et les paramètres.


def _parametres(schema: type[BaseModel]):
    """Paramètres de requête, où une valeur vide (`?statut=`) vaut un paramètre absent."""

    def lire(requete: Request, _: Lecteur):
        try:
            return schema.model_validate({c: v for c, v in requete.query_params.items() if v != ""})
        except ValidationError as e:
            raise RequestValidationError([{**p, "loc": ("query", *p["loc"])} for p in e.errors()]) from None

    return lire


def _cas_lisible(id: str, compte: Lecteur, bdd: Bdd) -> Cas:
    return services.trouver(bdd, compte, id)


def _cas_modifiable(id: str, compte: Expert, bdd: Bdd) -> Cas:
    return services.trouver(bdd, compte, id)


Filtre = Annotated[schemas.FiltreCas, Depends(_parametres(schemas.FiltreCas))]
Format = Annotated[FormatExport, Depends(_parametres(FormatExport))]
CasLisible = Annotated[Cas, Depends(_cas_lisible)]
CasModifiable = Annotated[Cas, Depends(_cas_modifiable)]


@routeur.get("/cases", response_model=schemas.PageCas)
def lister(compte: Lecteur, bdd: Bdd, filtre: Filtre):
    return services.lister(bdd, compte, filtre)


@routeur.get("/cases/{id}", response_model=schemas.CasDetail)
def lire(cas: CasLisible, bdd: Bdd):
    return services.detailler(bdd, cas)


@routeur.patch("/cases/{id}", response_model=schemas.CasDetail)
def corriger(compte: Expert, cas: CasModifiable, bdd: Bdd, saisie: schemas.CorrectionCas):
    return services.corriger(bdd, compte, cas, saisie)


@routeur.post("/cases/{id}/validation", response_model=schemas.CasDetail)
def decider(compte: Expert, cas: CasModifiable, bdd: Bdd, saisie: schemas.DecisionCas):
    return services.decider(bdd, compte, cas, saisie)


@routeur.post("/cases/{id}/issues", response_model=schemas.Incoherence, status_code=201)
def signaler(compte: Expert, cas: CasModifiable, bdd: Bdd, saisie: schemas.SaisieIncoherence):
    return services.signaler(bdd, compte, cas, saisie)


@routeur.get("/issues", response_model=list[schemas.Incoherence])
def lister_incoherences(compte: Lecteur, bdd: Bdd):
    return services.lister_incoherences(bdd, compte)


@routeur.get("/exports")
def exporter(compte: Lecteur, bdd: Bdd, choix: Format, filtre: Filtre):
    cas = _CasDetails.validate_python(services.tout_lire(bdd, compte, filtre))
    csv = choix.format == "csv"
    contenu = vers_csv(cas).encode() if csv else _CasDetails.dump_json(cas)
    journaliser(bdd, compte, "export", f"{choix.format}, {len(cas)} cas")
    bdd.commit()
    nom = f"cas-cliniques-{horloge.iso(horloge.maintenant())[:10]}.{choix.format}"
    return Response(contenu, headers={
        "Content-Type": "text/csv; charset=utf-8" if csv else "application/json; charset=utf-8",
        "Content-Disposition": f'attachment; filename="{nom}"',
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
    })
