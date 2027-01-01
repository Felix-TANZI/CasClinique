from fastapi import APIRouter
from sqlalchemy import select

from .. import schemas
from ..ingestion import expirer_extractions, lancer_extraction
from ..modeles import Extraction
from ..securite import Admin, Bdd

routeur = APIRouter(tags=["Extractions"])


@routeur.post("/extractions", status_code=202, response_model=schemas.Extraction)
def lancer(admin: Admin, bdd: Bdd):
    """Dépose un ordre. L'agent de COMPUCLINIC vient le chercher par le canal sécurisé."""
    return lancer_extraction(bdd, admin)


@routeur.get("/extractions", response_model=list[schemas.Extraction])
def lister(_: Admin, bdd: Bdd):
    expirer_extractions(bdd)
    return bdd.scalars(select(Extraction).order_by(Extraction.lancee_le.desc())).all()
