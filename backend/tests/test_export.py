import csv
import io

import pytest

from app import horloge
from app.export import cellule_csv
from app.modeles import Cas, EvenementAudit


@pytest.mark.parametrize("valeur", ["=1+1", "+1", "-1", "@SOMME(A1)", "\t=1", " =1", "＝1", "\ufeff=1", "\nx"])
def test_neutralise_les_formules(valeur):
    assert cellule_csv(valeur) == f"\"'{valeur}\""


def test_double_les_guillemets_et_garde_un_texte_ordinaire():
    assert cellule_csv('dit "oui" ; puis non') == '"dit ""oui"" ; puis non"'
    assert cellule_csv(None) == '""'
    assert cellule_csv(0) == '"0"'


def test_exporte_en_csv_protege(client, bdd):
    bdd.get(Cas, "cas-inf-001").pathologie = "=HYPERLINK(1)"
    bdd.commit()
    r = client("expert.infectio").get("/exports", params={"format": "csv"})
    texte = r.content.decode("utf-8")
    assert texte.startswith("\ufeff") and texte.endswith("\r\n")
    assert "\"'=HYPERLINK(1)\"" in texte
    jour = horloge.iso(horloge.maintenant())[:10]
    assert r.headers["content-disposition"] == f'attachment; filename="cas-cliniques-{jour}.csv"'
    assert r.headers["content-type"] == "text/csv; charset=utf-8"
    assert (r.headers["cache-control"], r.headers["x-content-type-options"]) == ("no-store", "nosniff")

    lignes = list(csv.DictReader(io.StringIO(texte[1:], newline=""), delimiter=";"))
    assert list(lignes[0]) == [
        "code", "fictif", "statut", "specialite", "pathologie", "difficulte", "version", "modifie_le", "motif", "age",
        "sexe", "symptomes", "constantes", "examen_physique", "examens", "diagnostic", "differentiels",
        "conduite_a_tenir", "explication", "sources", "rubriques_manquantes",
    ]
    # Par défaut : le plus récemment modifié d'abord, comme la liste.
    assert [x["code"] for x in lignes] == ["INF-003", "INF-001"]  # INF-002 a des champs suspects.
    assert lignes[1]["modifie_le"] == "2026-12-14T10:15:00.000Z"
    assert (lignes[1]["fictif"], lignes[1]["rubriques_manquantes"]) == ("oui", "antecedents_familiaux")


def test_exporte_en_json_avec_les_filtres_et_sans_pagination(client, bdd):
    admin = client("admin")
    r = admin.get("/exports", params={"format": "json", "taille": "1", "tri": "code", "ordre": "asc", "statut": ""})
    assert r.headers["content-type"] == "application/json; charset=utf-8"
    codes = [c["code"] for c in r.json()]
    assert codes == ["CAR-001", "CAR-002", "CAR-003", "INF-001", "INF-003"]
    assert r.json()[0] == admin.get("/cases/cas-car-001").json()
    r = admin.get("/exports", params={"format": "json", "statut": "a_verifier", "recherche": "hypertensive"})
    assert [c["code"] for c in r.json()] == ["CAR-003"]
    traces = [(e.acteur, e.cible) for e in bdd.query(EvenementAudit).filter_by(action="export")]
    assert traces == [("admin", "json, 5 cas"), ("admin", "json, 1 cas")]


def test_n_exporte_ni_cas_douteux_ni_extrait_suspect(client, bdd):
    expert = client("expert.infectio")
    suspects = bdd.get(Cas, "cas-inf-002").champs_suspects
    assert suspects and not any(s["traite"] for s in suspects)
    assert [c["code"] for c in expert.get("/cases", params={"anonymise": "oui", "tri": "code", "ordre": "asc"}).json()[
        "elements"]] == ["INF-001", "INF-003"]
    assert expert.get("/cases", params={"anonymise": "non"}).status_code == 422
    bdd.get(Cas, "cas-inf-002").champs_suspects = [{**s, "traite": True} for s in suspects]
    bdd.commit()
    relu = next(c for c in expert.get("/exports", params={"format": "json"}).json() if c["code"] == "INF-002")
    assert relu["champs_suspects"] == []


def test_limite_l_export_a_la_specialite_et_controle_le_format(client):
    r = client("expert.cardio").get("/exports", params={"format": "json"})
    assert {c["specialite_id"] for c in r.json()} == {"cardiologie"}
    for parametres in ({"format": "pdf"}, {}, {"format": ""}, {"format": "csv", "page": "0"}):
        assert client("expert.cardio").get("/exports", params=parametres).status_code == 422
    assert client("apprenant1").get("/exports").status_code == 403
    assert client(None).get("/exports").status_code == 401
