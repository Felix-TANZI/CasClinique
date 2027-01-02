import copy
import json
import time
import uuid

import pytest
from fastapi.testclient import TestClient

from agent.client import entetes_signes
from agent.fausse_base import creer
from agent.lecture import ouvrir
from agent.structuration import structurer
from app import canal, ingestion
from app.bdd import session_bdd
from app.canal import ReglagesCanal, creer_canal, reglages_canal, signer
from app.modeles import Cas, EvenementAudit, Extraction, Incoherence, MessageAgent, Specialite, VersionCas
from app.schemas import CasDetail

SECRET = "secret-du-canal-de-test-" * 2


@pytest.fixture
def agent(fabrique):
    """agent("GET", "/agent/ordres") : message signé. `entetes` remplace la signature, `brut` le corps."""

    def session():
        with fabrique() as s:
            yield s

    application = creer_canal()
    application.dependency_overrides |= {
        session_bdd: session, reglages_canal: lambda: ReglagesCanal(_env_file=None, secret=SECRET)}
    http = TestClient(application)

    def appeler(methode, chemin, donnees=None, *, brut=None, entetes=None):
        corps = brut if brut is not None else b"" if donnees is None else json.dumps(donnees).encode()
        signes = entetes_signes(SECRET, methode, chemin, corps) if entetes is None else entetes
        return http.request(methode, chemin, content=corps, headers=signes)

    return appeler


@pytest.fixture(scope="module")
def contenu(tmp_path_factory):
    consultation = next(ouvrir(creer(tmp_path_factory.mktemp("base") / "f.db")).consultations())
    c = structurer(consultation)
    c["motif"] = "Fièvre et toux depuis 5 jours"
    return c


@pytest.fixture
def cas(contenu):
    def fabriquer(n=1, **modifications):
        return {"empreinte": f"{n:064x}", "specialite": "Infectiologie", "pathologie": "Fièvre à explorer",
                "difficulte": 2, "contenu": copy.deepcopy(contenu), "champs_suspects": [], **modifications}

    return fabriquer


@pytest.fixture
def ordre(client, agent):
    def lancer():
        assert client("admin").post("/extractions").status_code == 202
        return agent("GET", "/agent/ordres").json()["extraction"]["id"]

    return lancer


def lot(extraction, *cas, numero=0, **autres):
    return {"extraction_id": extraction, "lot": numero, "source_fictive": True, "cas": list(cas), **autres}


# --- Signature ---


def signes(horodatage=None, numero=None, secret=SECRET, methode="GET", chemin="/agent/ordres", corps=b""):
    horodatage, numero = str(horodatage or int(time.time())), numero or str(uuid.uuid4())
    return {"X-Agent-Horodatage": horodatage, "X-Agent-Numero": numero,
            "X-Agent-Signature": signer(secret, methode, chemin, horodatage, numero, corps)}


@pytest.mark.parametrize(("entetes", "code"), [
    ({}, "signature_absente"),
    (signes() | {"X-Agent-Signature": "é"}, "signature_absente"),
    (signes() | {"X-Agent-Horodatage": "demain"}, "signature_absente"),
    (signes(secret="autre-secret-" * 4), "signature_invalide"),
    (signes(methode="POST"), "signature_invalide"),
    (signes(chemin="/agent/retours"), "signature_invalide"),
    (signes(corps=b"x"), "signature_invalide"),
    (signes() | {"X-Agent-Numero": str(uuid.uuid4())}, "signature_invalide"),
])
def test_message_refuse(agent, bdd, entetes, code):
    entetes = {c: v.encode() for c, v in entetes.items()}
    r = agent("GET", "/agent/ordres", entetes=entetes)
    assert (r.status_code, r.json()["code"]) == (401, code)
    assert set(r.json()) == {"code", "message"}
    evenement = bdd.query(EvenementAudit).one()
    assert (evenement.acteur, evenement.action, evenement.resultat) == ("agent", "extraction", "refus")
    assert bdd.query(MessageAgent).count() == 0  # Un message non authentique ne brûle aucun numéro.


def test_fenetre_de_cinq_minutes(agent):
    maintenant = int(time.time())
    for ecart, statut in ((-310, 401), (310, 401), (-280, 200), (280, 200)):
        assert agent("GET", "/agent/ordres", entetes=signes(maintenant + ecart)).status_code == statut


def test_parametres_couverts_par_la_signature(agent):
    r = agent("GET", "/agent/ordres?tout=1", entetes=signes())
    assert r.json()["code"] == "signature_invalide"
    assert agent("GET", "/agent/ordres?tout=1").status_code == 200


def test_rejeu_refuse_et_numeros_purges(agent, bdd, temps):
    entetes = signes()
    assert agent("GET", "/agent/ordres", entetes=entetes).status_code == 200
    r = agent("GET", "/agent/ordres", entetes=entetes)
    assert (r.status_code, r.json()["code"]) == (401, "message_rejoue")
    temps.avancer(minutes=16)
    futur = int(time.time()) + 16 * 60
    assert agent("GET", "/agent/ordres", entetes=signes(futur)).status_code == 200
    assert bdd.query(MessageAgent).count() == 1
    # Une fois son numéro purgé, l'ancien message reste refusé par son horodatage.
    assert agent("GET", "/agent/ordres", entetes=entetes).json()["code"] == "message_perime"


def test_toutes_les_routes_exigent_une_signature(agent, bdd):
    routes = [("GET", "/agent/ordres"), ("POST", "/ingestion/cases"), ("POST", "/agent/extractions/x/fin"),
              ("GET", "/agent/retours"), ("POST", "/agent/retours/x")]
    declarees = {(m, r.path) for r in canal.routeur.routes for m in r.methods}
    assert len(declarees) == len(routes)
    for methode, chemin in routes:
        assert agent(methode, chemin, entetes={}).status_code == 401
    assert [e.action for e in bdd.query(EvenementAudit)] == ["extraction"] * 3 + ["retour"] * 2


def test_corps_trop_grand(agent, monkeypatch):
    monkeypatch.setattr(canal, "TAILLE_MAX", 100)
    r = agent("POST", "/ingestion/cases", brut=b"x" * 101)
    assert (r.status_code, r.json()["code"]) == (413, "corps_trop_grand")


def test_routes_separees(agent, client):
    assert agent("POST", "/extractions").status_code == agent("GET", "/openapi.json").status_code == 404
    assert client("admin").get("/agent/ordres").status_code == 404


def test_configuration_absente(monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)
    for secret in ("", "trop-court"):
        monkeypatch.setenv("CANAL_SECRET", secret)
        reglages_canal.cache_clear()
        with pytest.raises(RuntimeError, match="CANAL_SECRET") as e:
            reglages_canal()
        assert "trop-court" not in str(e.value)
    reglages_canal.cache_clear()


# --- Ingestion ---


def test_extraction_complete(agent, client, bdd, ordre, cas):
    e = ordre()
    suspect = {"champ": "motif", "extrait": "[NOM MASQUÉ]", "raison": "Nom de personne possible"}
    incomplet = cas(2, specialite="cardiologie", champs_suspects=[suspect])
    incomplet["contenu"]["constantes"] = []
    r = agent("POST", "/ingestion/cases", lot(e, cas(1), incomplet))
    assert r.json() == {"crees": 2, "doublons": 0, "refuses": 0}
    fin = agent("POST", f"/agent/extractions/{e}/fin", {"consultations_lues": 2, "erreurs": []}).json()
    assert (fin["statut"], fin["cas_crees"], fin["champs_suspects"]) == ("reussie", 2, 1)
    assert agent("GET", "/agent/ordres").json() == {"extraction": None}
    assert client("admin").get("/extractions").json()[0] == fin

    premier, second = bdd.query(Cas).filter(Cas.code.like("EXT-%")).order_by(Cas.code)
    assert (premier.code, second.code) == ("EXT-001", "EXT-002")
    assert (second.statut, second.fictif, second.specialite_id) == ("a_verifier", True, "cardiologie")
    assert "constantes" in second.rubriques_manquantes  # TU10, TF03
    assert {p["champ"]: p["statut"] for p in second.provenance}["constantes"] == "absent"
    assert second.champs_suspects == [{"id": f"{second.id}-suspect-1", **suspect, "traite": False}]
    version = bdd.query(VersionCas).filter_by(cas_id=second.id).one()
    assert (version.action, version.auteur) == ("creation", "Agent d'extraction")
    CasDetail.model_validate({**vars(second), "champs_suspects_restants": 1, "historique": [version]})
    audit = bdd.query(EvenementAudit).order_by(EvenementAudit.numero.desc()).first()
    assert (audit.role, audit.cible, audit.resultat) == ("agent", "2 cas créés", "succes")


def test_doublon_entre_deux_extractions(agent, bdd, ordre, cas):
    for attendu in ({"crees": 1, "doublons": 0, "refuses": 0}, {"crees": 0, "doublons": 1, "refuses": 0}):
        e = ordre()
        assert agent("POST", "/ingestion/cases", lot(e, cas(1))).json() == attendu
        agent("POST", f"/agent/extractions/{e}/fin", {"consultations_lues": 1, "erreurs": []})
    assert bdd.query(Cas).filter(Cas.code.like("EXT-%")).count() == 1


def test_lot_rejoue_sans_double_compte(agent, bdd, ordre, cas):
    e = ordre()
    for _ in range(2):  # Même lot, nouveau message signé : la première réponse s'était perdue.
        assert agent("POST", "/ingestion/cases", lot(e, cas(1), cas(1))).status_code == 200
    extraction = bdd.get(Extraction, e)
    assert (extraction.cas_crees, extraction.doublons_ignores) == (1, 1)


def test_cas_refuses_un_par_un(agent, bdd, ordre, cas):
    bdd.add(Specialite(id="nephro", nom="Néphrologie", active=False))
    bdd.commit()
    inconnu, mail, telephone, sans_motif, type_faux, reponse = (cas(n) for n in range(2, 8))
    inconnu["contenu"]["donnees_personnelles"]["nom"] = "Fictif"
    mail["contenu"]["motif"] = "Écrire à personne@exemple.invalid"
    telephone["contenu"]["antecedents_familiaux"] = "Appeler le 6 99 00 00 01"
    sans_motif["contenu"]["motif"] = " "
    type_faux["contenu"]["constantes"][0]["valeur"] = 38
    reponse["patient"] = "Fictif"
    suspect = cas(8, champs_suspects=[{"champ": "motif", "extrait": "+237 699 00 00 01", "raison": "x"}])
    e = ordre()
    r = agent("POST", "/ingestion/cases", lot(
        e, cas(1), inconnu, mail, telephone, sans_motif, type_faux, reponse, suspect, cas(9, specialite="Dermatologie"),
        cas(10, specialite="néphrologie"), cas(11, empreinte="CONS-0001")))
    assert r.json() == {"crees": 1, "doublons": 0, "refuses": 10}
    fin = agent("POST", f"/agent/extractions/{e}/fin", {"consultations_lues": 11, "erreurs": []}).json()
    codes = [x["code"] for x in fin["erreurs"]]
    assert fin["statut"] == "partielle"
    assert {c: codes.count(c) for c in codes} == {"cas_invalide": 5, "identifiant_detecte": 3, "specialite_inconnue": 2}
    assert "exemple.invalid" not in json.dumps(fin)


@pytest.mark.parametrize("texte", ["TA 120/80 puis 130/90, 38,5 °C", "200 180 160 mg/dL", "plaquettes 245 000 /mm3",
                                   "1000 mg x 3 pendant 10 jours", "Pouls 96, SpO2 98 %, poids 72 kg"])
def test_valeurs_cliniques_acceptees(texte):
    assert not ingestion.contient_identifiant(texte)


def test_enveloppe_stricte(agent, bdd, ordre, cas):
    e = ordre()
    for mauvais in (lot(e, cas(1), nom="x"), lot(e), lot(e, cas(1), source_fictive="oui"), [], lot(e, cas(1), lot=-1)):
        r = agent("POST", "/ingestion/cases", mauvais)
        assert (r.status_code, r.json()["code"]) == (422, "message_invalide")
    assert agent("POST", "/ingestion/cases", brut=b"{").status_code == 422
    assert agent("POST", f"/agent/extractions/{e}/fin",
                 {"consultations_lues": 1, "erreurs": ["Nom du patient"]}).status_code == 422
    assert agent("POST", "/ingestion/cases", lot("absente", cas(1))).status_code == 404


def test_extraction_terminee_ou_expiree(agent, bdd, ordre, cas, temps):
    e = ordre()
    temps.avancer(minutes=6)
    corps = json.dumps(lot(e, cas(1))).encode()
    entetes = signes(int(time.time()) + 360, methode="POST", chemin="/ingestion/cases", corps=corps)
    r = agent("POST", "/ingestion/cases", brut=corps, entetes=entetes)
    assert (r.status_code, r.json()["code"]) == (409, "extraction_terminee")
    assert bdd.get(Extraction, e).statut == "echouee"


# --- Retours ---


@pytest.fixture
def incoherence(bdd):
    from app import horloge

    cas = bdd.query(Cas).first()
    i = Incoherence(cas_id=cas.id, champ="motif", description="Le motif contredit l'examen.", auteur="Expert",
                    signalee_le=horloge.maintenant())
    bdd.add(i)
    bdd.commit()
    return i


def test_retours(agent, bdd, incoherence):
    premier = agent("GET", "/agent/retours").json()["retours"]
    assert set(premier[0]) == {"id", "empreinte", "cas_code", "champ", "description"}
    bdd.refresh(incoherence)
    transmise = incoherence.transmise_le
    assert transmise
    assert agent("GET", "/agent/retours").json()["retours"] == premier  # Réponse perdue : redemandée.

    chemin = f"/agent/retours/{incoherence.id}"
    traite = agent("POST", chemin, {"reponse": "Dossier corrigé."})
    assert traite.status_code == 200
    assert agent("POST", chemin, {"reponse": "Autre réponse."}).json() == traite.json()
    bdd.refresh(incoherence)
    assert (incoherence.reponse, incoherence.transmise_le) == ("Dossier corrigé.", transmise)
    assert agent("GET", "/agent/retours").json() == {"retours": []}
    cibles = [e.cible.split(" : ")[1] for e in bdd.query(EvenementAudit).filter_by(action="retour")]
    assert cibles == ["transmis", "traité"]


def test_reponse_de_retour_controlee(agent, bdd, incoherence):
    chemin = f"/agent/retours/{incoherence.id}"
    for reponse, code in (("Appeler le 699 00 00 01", "identifiant_detecte"), ("  ", "message_invalide")):
        r = agent("POST", chemin, {"reponse": reponse})
        assert (r.status_code, r.json()["code"]) == (422, code)
    assert agent("POST", "/agent/retours/absent", {"reponse": "Vu."}).status_code == 404
    bdd.refresh(incoherence)
    assert incoherence.traitee_le is None
