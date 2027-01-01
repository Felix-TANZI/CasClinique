import json

from app.amorce import FICHIER, amorcer
from app.modeles import Cas, Compte
from app.schemas import ContenuCas

from .conftest import MOT_DE_PASSE


def test_les_cas_livres_respectent_le_contrat():
    for cas in json.loads(FICHIER.read_text(encoding="utf-8"))["cas"]:
        assert ContenuCas.model_validate(cas["contenu"]).model_dump() == cas["contenu"]


def test_l_amorce_est_rejouable(bdd):
    amorcer(bdd, MOT_DE_PASSE)
    assert (bdd.query(Cas).count(), bdd.query(Compte).count()) == (6, 5)


def test_route_inconnue(client):
    r = client(None).get("/inconnue")
    assert (r.status_code, r.json()["code"]) == (404, "route_inconnue")
