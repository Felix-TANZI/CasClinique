from app.ingestion import FinExtraction, prendre_ordre, terminer_extraction
from app.modeles import EvenementAudit, Extraction


def test_lancement_et_conflit(client, bdd):
    admin = client("admin")
    r = admin.post("/extractions")
    assert r.status_code == 202
    corps = r.json()
    assert (corps["statut"], corps["auteur"], corps["terminee_le"], corps["erreurs"]) == (
        "en_cours", "Administrateur", None, [])
    assert set(corps) == {"id", "statut", "lancee_le", "terminee_le", "auteur", "consultations_lues", "cas_crees",
                          "doublons_ignores", "champs_suspects", "erreurs"}
    r = admin.post("/extractions")
    assert (r.status_code, r.json()["code"]) == (409, "extraction_en_cours")
    assert [e.cible for e in bdd.query(EvenementAudit).filter_by(action="extraction")] == ["lancement"]


def test_reserve_a_l_administrateur(client):
    for compte, statut in ((None, 401), ("apprenant1", 403), ("expert.infectio", 403)):
        c = client(compte)
        assert (c.get("/extractions").status_code, c.post("/extractions").status_code) == (statut, statut)


def test_plus_recente_en_premier(client, bdd, temps):
    admin = client("admin")
    premiere = admin.post("/extractions").json()["id"]
    terminer_extraction(bdd, premiere, FinExtraction(consultations_lues=0, erreurs=[]))
    temps.avancer(seconds=10)
    seconde = admin.post("/extractions").json()["id"]
    assert [e["id"] for e in admin.get("/extractions").json()] == [seconde, premiere]


def test_agent_injoignable_ne_bloque_pas(client, bdd, temps):
    admin = client("admin")
    admin.post("/extractions")
    temps.avancer(minutes=4)
    assert admin.get("/extractions").json()[0]["statut"] == "en_cours"
    temps.avancer(minutes=2)
    e = admin.get("/extractions").json()[0]
    assert (e["statut"], [x["code"] for x in e["erreurs"]]) == ("echouee", ["agent_injoignable"])
    assert e["terminee_le"]
    # Et par un nouveau lancement, sans lecture entre les deux.
    admin.post("/extractions")
    temps.avancer(minutes=6)
    assert admin.post("/extractions").status_code == 202
    assert sorted(x.statut for x in bdd.query(Extraction)) == ["echouee", "echouee", "en_cours"]


def test_delai_compte_depuis_la_prise(client, bdd, temps):
    admin = client("admin")
    admin.post("/extractions")
    temps.avancer(minutes=4)
    assert prendre_ordre(bdd).prise_le
    temps.avancer(minutes=4)
    assert admin.get("/extractions").json()[0]["statut"] == "en_cours"


def test_statuts_de_fin(client, bdd, temps):
    admin = client("admin")
    for lues, erreurs, attendu in ((3, 0, "reussie"), (3, 1, "partielle"), (1, 1, "echouee"), (0, 1, "echouee")):
        temps.avancer(seconds=1)
        identifiant = admin.post("/extractions").json()["id"]
        fin = FinExtraction(consultations_lues=lues, erreurs=["consultation_non_preparee"] * erreurs)
        assert terminer_extraction(bdd, identifiant, fin).statut == attendu
        # Répétée après une réponse perdue : rien ne change.
        autre = FinExtraction(consultations_lues=99, erreurs=[])
        assert terminer_extraction(bdd, identifiant, autre).consultations_lues == lues
