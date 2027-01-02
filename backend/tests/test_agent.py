import json
import logging
import sqlite3
import ssl
import subprocess
import sys
from dataclasses import replace
from datetime import date
from pathlib import Path

import httpx
import pytest
from cryptography import x509

from agent import client as module_client
from agent.anonymisation import (
    LIEU,
    NOM,
    Resultat,
    anonymiser,
    date_relative,
    identifiant_restant,
    masquer_texte,
    plier,
    region,
    tranche_age,
)
from agent.client import Canal, ErreurCanal, entetes_signes, passer, preparer, traiter_retours
from agent.empreinte import empreinte
from agent.fausse_base import creer
from agent.lecture import Consultation, Identite, ouvrir
from agent.structuration import structurer
from app import horloge
from app.canal import signer
from app.modeles import Cas, Incoherence
from app.schemas import ContenuCas
from outils import certificats
from outils.demo_securite import PREUVES, banc, extraire, fuites, textes_recus

BACKEND = Path(__file__).parent.parent
CLE = "cle-d-empreinte-de-test-" * 2
IDENTITE = Identite(noms=("Mbarfic", "Jean-Paul", "Élodie N'Gofic Ba"), telephones=("+237 699 00 00 11",),
                    emails=("jp@exemple.invalid",), numeros=("DOS-2024-0042",), lieux=("Quartier Fictiville",))


@pytest.fixture
def source(tmp_path):
    return ouvrir(creer(tmp_path / "fausse.db"))


@pytest.fixture
def consultations(source):
    return {c.identifiant: c for c in source.consultations()}


# --- Anonymisation ---


def test_tu08_nom_telephone_email():
    texte, suspect = masquer_texte("Mme Ngonofic, tél. 699 00 00 01, a.ngonofic@exemple.invalid, tousse")
    assert texte == "Mme [NOM MASQUÉ], tél. [TÉLÉPHONE MASQUÉ], [E-MAIL MASQUÉ], tousse"
    assert "Ngonofic" not in suspect["extrait"]


@pytest.mark.parametrize("texte", [
    "Vu avec Mbarfic hier", "MBARFIC tousse", "mbarfic va mieux", "jean paul va mieux", "Jean-Paul", "elodie se plaint",
    "ÉLODIE N’GOFIC", "Mme n gofic", "N GOFIC", "Mbar\u200bfic", "E\u0301lodie", "mbarfic1985", "_mbarfic_",
    "Ba tousse", "Mbarrfic est venu",  # faute de frappe
])
def test_noms_du_dossier_sous_toutes_leurs_formes(texte):
    masque, suspect = masquer_texte(texte, IDENTITE)
    assert NOM in masque and suspect
    plie = plier(masque)
    assert not any(n in plie for n in ("mbarfic", "gofic", "elodie", "paul", "mbarrfic"))
    assert "Ba " not in masque


@pytest.mark.parametrize(("texte", "attendu"), [
    ("Adressé par le Dr Tchoufic", "Adressé par le Dr [NOM MASQUÉ]"),
    ("vu par dr tchoufic", "vu par dr [NOM MASQUÉ]"),
    ("mme ngofic alice tousse", "mme [NOM MASQUÉ] tousse"),
    ("Dr. A. B. Foufic a prescrit", "Dr. [NOM MASQUÉ] a prescrit"),
    ("Pr Constant Zofic", "Pr [NOM MASQUÉ]"),
    ("s'appelle ngofic", "s'appelle [NOM MASQUÉ]"),
    ("envoyé par ngofic", "envoyé par [NOM MASQUÉ]"),
    ("Mballafic Etienne tousse", "[NOM MASQUÉ] tousse"),
    ("Ngofic, 34 ans, toux", "[NOM MASQUÉ], 34 ans, toux"),
    ("Ngofic se plaint de toux", "[NOM MASQUÉ] se plaint de toux"),
    ("accompagné de son ami Gontran", "accompagné de son ami [NOM MASQUÉ]"),
    ("PATIENT VENU AVEC TCHOUFIC POUR FIEVRE", "PATIENT VENU AVEC [NOM MASQUÉ] POUR FIEVRE"),
    ("Mme Ngofic Alice. Fièvre à 38", "Mme [NOM MASQUÉ]. Fièvre à 38"),
])
def test_noms_inconnus_du_dossier(texte, attendu):
    assert masquer_texte(texte)[0] == attendu


@pytest.mark.parametrize("texte", [
    "+237 699 00 00 01", "00237699000001", "699000001", "6 99 00 00 01", "699.00.00.01", "699-00-00-01", "699/00/00/01",
    "222 00 00 05", "tel : 33 00 00 01", "+33 6 00 00 00 01", "six neuf neuf zéro zéro un deux",
])
def test_telephones(texte):
    masque, _ = masquer_texte(f"Joindre au {texte} le soir", narratif=False)
    assert masque.endswith("[TÉLÉPHONE MASQUÉ] le soir")


@pytest.mark.parametrize("texte", ["a.b@exemple.invalid", "a.b @ exemple.invalid", "a.b[at]exemple.invalid",
                                   "AB@EXEMPLE"])
def test_emails(texte):
    assert masquer_texte(f"mail {texte}")[0] == "mail [E-MAIL MASQUÉ]"


@pytest.mark.parametrize("texte", ["12/03/2025", "12-03-25", "12.03.2025", "2025-03-12", "12 mars 2025", "1er mars",
                                   "12 MARS 2025", "douze mars", "lundi 3 août", "mars 2025", "2019", "03/2019"])
def test_dates(texte):
    masque, _ = masquer_texte(f"vu {texte}")
    assert "[DATE MASQUÉE]" in masque and not any(c.isdigit() for c in masque)


@pytest.mark.parametrize("texte", ["Yaoundé", "YAOUNDE", "Abong-Mbang", "abong mbang", "Gabon", "Côte d'Ivoire",
                                   "quartier nkolfic", "village Nkolfic", "Guider"])
def test_lieux(texte):
    masque, _ = masquer_texte(f"habite à {texte}")
    assert LIEU in masque and "fic" not in masque


@pytest.mark.parametrize("texte", ["CMP-2026-00101", "dossier 45879", "n° 45", "CNI 109283746", "assurance ASF900101",
                                   "matricule : 12-345/A"])
def test_numeros(texte):
    assert "[NUMÉRO MASQUÉ]" in masquer_texte(f"voir {texte}")[0]


@pytest.mark.parametrize("texte", [
    "Fièvre à 38,5 °C, tension 120/80, il y a 3 jours", "TA 120/80 130/90 110/70", "Pouls 96/min, SpO2 98 %, FR 22",
    "Glycémie 200 180 160 mg/dL", "Paracétamol 1000 mg x 3/jour pendant 7 jours", "2000 UI, Hb 11,2 g/dL, CD4 350",
    "plaquettes 245 000 /mm3", "PR allongé à 160 ms", "M. tuberculosis positif", "Glasgow 13/15", "PA 12/8 le matin",
    "Prise 1-0-1 depuis 2 semaines", "poids 72 kg, taille 1,75 m, IMC 23,5", "suivi au centre de santé",
    "Sus-décalage de ST de 3 mm en DII", "Somnolente, désorientée",
])
def test_valeurs_cliniques_conservees(texte):
    assert masquer_texte(texte)[0] == texte


def test_cas_reels_du_projet_peu_abimes():
    """Les cas de démonstration, déjà sans identifiant, ne doivent pas être masqués davantage."""
    cas = json.loads((BACKEND / "donnees" / "cas_initiaux.json").read_text(encoding="utf-8"))["cas"]
    for c in cas:
        for s in c["contenu"]["symptomes"]:
            assert masquer_texte(s["nom"], narratif=False)[0] == s["nom"]
        for t in filter(None, [c["contenu"]["motif"], *(e["resultat"] for e in c["contenu"]["examen_physique"])]):
            assert masquer_texte(t)[0] == t


def test_mot_douteux_signale_sans_etre_ecrit():
    texte, suspect = masquer_texte("Zorglub depuis hier")
    assert texte == "Zorglub depuis hier"
    assert "Zorglub" not in suspect["extrait"] and "vérifier" in suspect["raison"]


def test_detecteur_ajoutable():
    class Modele:
        def trouver(self, texte):
            return [(texte.index("ngofic"), texte.index("ngofic") + 6, NOM)]

    phrase = "vu avec ngofic hier"
    assert masquer_texte(phrase)[0] == phrase  # Limite connue des règles seules, écrite dans CANAL.md.
    assert masquer_texte(phrase, detecteurs=[Modele()])[0] == "vu avec [NOM MASQUÉ] hier"


def test_generalisations():
    assert [tranche_age(n) for n in (0, 4, 9, 16, 34, 79, 97)] == [
        "Moins de 2 ans", "2-5 ans", "6-9 ans", "15-19 ans", "30-39 ans", "70-79 ans", "80 ans et plus"]
    jour = date(2026, 3, 10)
    cas = {"2026-03-05": "il y a 5 jours", "10/03/2026": "le jour même",
           "depuis le 1er février 2026": "il y a 5 semaines",
           "2015-06-20": "il y a 11 ans", "2019": "il y a environ 7 ans", "2026-03-12": None, "il y a 3 jours": None}
    assert {t: date_relative(t, jour) for t in cas} == cas
    assert [region(t) for t in ("Yaoundé", "bertoua", "Gabon", "Guider", "Ouest", "Nkolfic")] == [
        "Région Centre", "Région Est", "Hors du Cameroun", "Région Nord", "Région Ouest", None]
    assert masquer_texte("Femme de 34 ans, toux depuis 10 ans")[0] == "Femme de 30-39 ans, toux depuis 10 ans"


def test_combinaison_identifiante(consultations):
    c = consultations["CONS-FIC-0002"]
    r = anonymiser(structurer(c), c)
    p = r.contenu["donnees_personnelles"]
    assert (p["profession"], p["nombre_enfants"], p["age"]) == ("[PROFESSION MASQUÉE]", "5 ou plus", "40-49 ans")
    assert [v["lieu"] for v in r.contenu["mode_de_vie"]["voyages"]] == ["Région Est", "Hors du Cameroun"]
    raisons = {s["champ"]: s["raison"] for s in r.suspects}
    assert "Combinaison" in raisons["donnees_personnelles"] and "donnees_personnelles.profession" in raisons


def test_fausse_base_sans_fuite(source, consultations):
    assert len(consultations) == 10
    for c in consultations.values():
        cas = preparer(c, CLE)
        ContenuCas.model_validate(cas["contenu"])
        assert not fuites(source, json.dumps(cas, ensure_ascii=False)), c.identifiant
        assert c.identifiant not in json.dumps(cas)


def test_dernier_controle_bloque_l_envoi(consultations, monkeypatch):
    c = consultations["CONS-FIC-0001"]
    monkeypatch.setattr(module_client, "anonymiser", lambda contenu, _: anonymiser_rien(contenu))
    with pytest.raises(ValueError, match="identifiant"):
        preparer(c, CLE)


def anonymiser_rien(contenu):
    r = Resultat(contenu, [])
    assert identifiant_restant(r, Identite(noms=("Ngonofic",)))
    return r


# --- Structuration, empreinte, lecture ---


def test_tu10_sans_constantes_rien_d_invente():
    vide = structurer(Consultation("x", "Cardiologie", date(2026, 1, 1), Identite(), {"motif": "Toux"}))
    assert ContenuCas.model_validate(vide).model_dump() == vide
    assert vide["constantes"] == vide["symptomes"] == vide["examens_complementaires"] == []
    assert set(vide["donnees_personnelles"].values()) == {None}
    assert vide["solution"]["diagnostic"] == "" and vide["solution"]["aides"] == [""] * 4
    with pytest.raises(ValueError):
        structurer(Consultation("x", "", date(2026, 1, 1), Identite(), {"motif": " "}))


def test_pertinence_provisoire_signalee(consultations):
    cas = preparer(consultations["CONS-FIC-0004"], CLE)
    assert "examens_complementaires.0.pertinence" in {s["champ"] for s in cas["champs_suspects"]}


def test_tu09_empreinte():
    assert empreinte(CLE, "C-1") == empreinte(CLE, " C-1 ") != empreinte(CLE, "C-2")
    assert empreinte(CLE, "C-1") != empreinte("autre", "C-1")
    assert len(empreinte(CLE, "C-1")) == 64


def test_lecture_seule(source):
    with source._connexion("ro") as base, pytest.raises(sqlite3.OperationalError, match="readonly"):
        base.execute("DELETE FROM patients")
    base.close()


def test_agent_independant_du_serveur():
    """Le code installé chez COMPUCLINIC ne doit dépendre ni de app/, ni de sqlalchemy."""
    code = ("import sys, agent.__main__, agent.fausse_base; "
            "print([m for m in sys.modules if m.split('.')[0] in ('app', 'sqlalchemy', 'fastapi', 'pydantic')])")
    r = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, capture_output=True, text=True, check=True)
    assert r.stdout.strip() == "[]"


def test_reglages_absents(tmp_path):
    r = subprocess.run([sys.executable, "-m", "agent", "--une-fois"], cwd=tmp_path, capture_output=True, text=True,
                       env={"PYTHONPATH": str(BACKEND), "SYSTEMROOT": "C:\\Windows", "PYTHONIOENCODING": "utf-8"},
                       encoding="utf-8")
    assert r.returncode == 1 and "AGENT_SECRET" in r.stderr and "Traceback" not in r.stderr


# --- Client ---


def test_meme_signature_des_deux_cotes():
    e = entetes_signes("s", "POST", "/a?b=1", b"corps")
    attendue = signer("s", "POST", "/a?b=1", e["X-Agent-Horodatage"], e["X-Agent-Numero"], b"corps")
    assert e["X-Agent-Signature"] == attendue


def test_relance_reseau_avec_nouveau_numero():
    numeros = []

    def repondre(requete):
        numeros.append(requete.headers["X-Agent-Numero"])
        if len(numeros) == 1:
            raise httpx.ConnectError("coupure")
        return httpx.Response(503 if len(numeros) == 2 else 200, json={"ok": True})

    configuration = module_client.Configuration("https://x", "s" * 32, CLE, Path(), Path(), Path())
    http = httpx.Client(transport=httpx.MockTransport(repondre), base_url="https://x")
    assert Canal(configuration, http, pause=0).appeler("GET", "/agent/ordres") == {"ok": True}
    assert len(set(numeros)) == 3


# --- Certificats ---


def test_certificats(tmp_path):
    dossier = certificats.creer(tmp_path / "c")
    lire = {n: x509.load_pem_x509_certificate((dossier / f"{n}.crt").read_bytes())
            for n in ("autorite", "canal", "agent")}
    san = lire["canal"].extensions.get_extension_for_class(x509.SubjectAlternativeName).value
    assert san.get_values_for_type(x509.DNSName) == ["localhost", "canal"]
    assert [str(i) for i in san.get_values_for_type(x509.IPAddress)] == ["127.0.0.1"]
    for nom, usage in (("canal", "serverAuth"), ("agent", "clientAuth")):
        lire[nom].verify_directly_issued_by(lire["autorite"])
        eku = lire[nom].extensions.get_extension_for_class(x509.ExtendedKeyUsage).value
        assert [u._name for u in eku] == [usage]
    avant = (dossier / "canal.key").read_bytes()
    with pytest.raises(FileExistsError, match="remplacer"):
        certificats.creer(dossier)
    assert (dossier / "canal.key").read_bytes() == avant
    certificats.creer(dossier, remplacer=True)
    assert (dossier / "canal.key").read_bytes() != avant


# --- De bout en bout, avec un vrai serveur mTLS ---


@pytest.fixture(scope="module")
def reel(tmp_path_factory):
    with banc(tmp_path_factory.mktemp("banc")) as b:
        yield b


def test_bout_en_bout(reel, caplog):
    caplog.set_level(logging.INFO)
    e = extraire(reel)
    assert (e.statut, e.consultations_lues, e.cas_crees, e.doublons_ignores) == ("partielle", 10, 9, 0)
    assert [x["code"] for x in e.erreurs] == ["specialite_inconnue"]
    assert e.champs_suspects > 0
    assert not fuites(reel.source, textes_recus(reel)) and not fuites(reel.source, caplog.text)

    e = extraire(reel)  # TF02
    assert (e.cas_crees, e.doublons_ignores) == (0, 9)

    with reel.base() as bdd:  # TF05
        cas = bdd.query(Cas).filter_by(code="EXT-001").one()
        i = Incoherence(cas_id=cas.id, champ="motif", description="Motif à relire, s'il vous plaît.", auteur="Expert",
                        signalee_le=horloge.maintenant())
        bdd.add(i)
        bdd.commit()
        identifiant, attendue = i.id, cas.empreinte_consultation
    with Canal(reel.agent) as c:
        assert passer(c, reel.source, reel.agent.cle_empreinte)
        assert traiter_retours(c, reel.source) == 0
    with reel.base() as bdd:
        i = bdd.get(Incoherence, identifiant)
        assert i.traitee_le and i.transmise_le and i.reponse.startswith("Réponse fictive")
    base = reel.source._connexion("ro")
    assert base.execute("SELECT id, empreinte FROM retours_casclinique").fetchall() == [(identifiant, attendue)]
    base.close()
    assert attendue in {empreinte(reel.agent.cle_empreinte, x.identifiant) for x in reel.source.consultations()}


@pytest.mark.parametrize(("titre", "preuve"), PREUVES[:5])
def test_preuves_de_la_demonstration(reel, titre, preuve):  # TF09
    assert preuve(reel), titre


def test_autres_certificats_refuses(reel, tmp_path):
    """Certificat d'une autre autorité, puis certificat du serveur utilisé comme client."""
    ailleurs = certificats.creer(tmp_path / "ailleurs")
    dossier = reel.agent.certificat.parent
    for ou, nom in ((ailleurs, "agent"), (dossier, "canal")):
        faux = replace(reel.agent, certificat=ou / f"{nom}.crt", cle=ou / f"{nom}.key")
        with Canal(faux, essais=1) as c, pytest.raises(httpx.TransportError):
            c.appeler("GET", "/agent/ordres")


def test_agent_verifie_le_serveur(reel, tmp_path):
    ailleurs = certificats.creer(tmp_path / "ailleurs")
    with (Canal(replace(reel.agent, autorite=ailleurs / "autorite.crt"), essais=1) as c,
          pytest.raises(httpx.ConnectError, match="CERTIFICATE_VERIFY_FAILED")):
        c.appeler("GET", "/agent/ordres")


def test_secret_different_refuse(reel):
    with Canal(replace(reel.agent, secret="x" * 40)) as c, pytest.raises(ErreurCanal, match="signature_invalide"):
        c.appeler("GET", "/agent/ordres")


def test_tls_1_3_negocie(reel):
    import socket

    contexte = module_client.contexte_tls(reel.agent)
    assert contexte.verify_mode == ssl.CERT_REQUIRED and contexte.check_hostname
    with (socket.create_connection(("127.0.0.1", reel.port)) as s,
          contexte.wrap_socket(s, server_hostname="127.0.0.1") as t):
        assert t.version() == "TLSv1.3"
