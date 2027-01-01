import threading
import time
from copy import deepcopy
from datetime import timedelta

import pytest
from sqlalchemy.orm import sessionmaker

from app import horloge, services_cas
from app.amorce import amorcer
from app.bdd import Base, creer_moteur
from app.erreurs import ErreurMetier
from app.modeles import Cas, Compte, EvenementAudit, Incoherence, VersionCas
from app.schemas import CorrectionCas, DecisionCas

from .conftest import MOT_DE_PASSE

INF, SUSPECT, CAR = "/cases/cas-inf-001", "/cases/cas-inf-002", "/cases/cas-car-001"
SIGNALEMENT = {"champ": "motif", "description": "Description assez longue"}


def correction(cas: dict, **modifications) -> dict:
    champs = ("version", "pathologie", "difficulte", "contenu", "provenance")
    return {c: cas[c] for c in champs} | {"champs_suspects_traites": [], "commentaire": None} | modifications


def decision(version: int, choix: str = "valide", commentaire: str | None = None) -> dict:
    return {"version": version, "decision": choix, "commentaire": commentaire}


def erreur(r) -> tuple[int, str]:
    return r.status_code, r.json()["code"]


# --- Droits ----------------------------------------------------------------


def test_tu11_un_expert_d_une_autre_specialite_n_a_aucun_acces(client):
    corps = correction(client("admin").get(INF).json())
    expert = client("expert.cardio")
    reponses = [
        expert.post(f"{INF}/validation", json=decision(2)),
        expert.get(INF),
        expert.patch(INF, json=corps),
        expert.post(f"{INF}/issues", json=SIGNALEMENT),
    ]
    attendu = {"code": "acces_refuse", "message": "Ce cas relève d'une autre spécialité."}
    assert [(r.status_code, r.json()) for r in reponses] == [(403, attendu)] * 4
    assert expert.get("/cases", params={"specialite_id": "infectiologie"}).json()["total"] == 0


@pytest.mark.parametrize("corps", [{"json": {}}, {"json": []}, {}, {"json": {"version": "x"}}])
def test_les_droits_passent_avant_le_corps(client, corps):
    ecritures = [("PATCH", INF), ("POST", f"{INF}/validation"), ("POST", f"{INF}/issues")]
    for identifiant, statut in ((None, 401), ("admin", 403), ("apprenant1", 403), ("expert.cardio", 403)):
        c = client(identifiant)
        assert [c.request(m, chemin, **corps).status_code for m, chemin in ecritures] == [statut] * 3
    statuts = {client("expert.infectio").request(m, chemin, **corps).status_code for m, chemin in ecritures}
    assert statuts <= {400, 422}


def test_les_droits_passent_avant_les_parametres(client):
    for chemin in ("/cases", "/exports", "/issues", INF):
        assert client(None).get(chemin, params={"page": "0"}).status_code == 401
        r = client("apprenant1").get(chemin, params={"page": "0"})
        assert r.status_code == 403
        assert r.json()["message"] == "Votre rôle ne permet pas cette action."


def test_un_cas_inconnu_est_introuvable(client):
    r = client("admin").get("/cases/inconnu")
    assert (r.status_code, r.json()) == (404, {"code": "introuvable", "message": "Cas introuvable."})


# --- Lecture ---------------------------------------------------------------


def test_filtre_cherche_trie_et_pagine(client):
    admin = client("admin")

    def codes(**p):
        return [c["code"] for c in admin.get("/cases", params=p).json()["elements"]]

    tous = ["CAR-001", "CAR-002", "CAR-003", "INF-001", "INF-002", "INF-003"]
    assert codes(tri="code", ordre="asc") == tous
    assert codes(tri="code") == tous[::-1]
    assert codes() == ["CAR-003", "INF-002", "CAR-002", "CAR-001", "INF-003", "INF-001"]
    assert codes(tri="code", ordre="asc", taille="2", page="2") == ["CAR-003", "INF-001"]
    assert codes(recherche="FIEVRE typhoide") == ["INF-002"]
    assert codes(recherche="inf 003") == ["INF-003"]
    assert codes(statut="a_verifier", specialite_id="cardiologie") == ["CAR-003"]
    assert codes(pathologie="Paludisme grave") == ["INF-003"]
    assert len(codes(statut="", difficulte="", recherche="", page="", tri="")) == 6
    par_difficulte = admin.get("/cases", params={"tri": "difficulte", "ordre": "asc"}).json()["elements"]
    assert [c["difficulte"] for c in par_difficulte] == sorted(c["difficulte"] for c in par_difficulte)
    page = admin.get("/cases", params={"taille": "4", "page": "2"}).json()
    assert (len(page["elements"]), page["total"], page["page"]) == (2, 6, 2)


@pytest.mark.parametrize("parametres", [
    {"page": "0"}, {"taille": "101"}, {"statut": "x"}, {"tri": "id"}, {"difficulte": "4"}, {"recherche": "a" * 101},
])
def test_refuse_un_parametre_hors_bornes(client, parametres):
    r = client("admin").get("/cases", params=parametres)
    assert erreur(r) == (422, "saisie_invalide")
    assert r.json()["message"].startswith(next(iter(parametres)))


def test_le_tri_ignore_les_accents_et_lit_les_nombres(client, bdd):
    noms = ["Zona", "épilepsie 10", "Epilepsie 9", "angine"]
    for cas, nom in zip(bdd.query(Cas).filter(Cas.id != "cas-inf-002", Cas.id != "cas-inf-003"), noms, strict=True):
        cas.pathologie = nom
    bdd.commit()
    elements = client("admin").get("/cases", params={"tri": "pathologie", "ordre": "asc"}).json()["elements"]
    ordre = [c["pathologie"] for c in elements if c["pathologie"] in noms]
    assert ordre == ["angine", "Epilepsie 9", "épilepsie 10", "Zona"]


def test_la_liste_ne_porte_pas_le_contenu_et_l_expert_voit_les_leurres(client):
    expert = client("expert.infectio")
    resume = expert.get("/cases", params={"statut": "a_verifier"}).json()["elements"][0]
    assert resume["champs_suspects_restants"] == 2
    assert not {"contenu", "historique", "conduites_leurres"} & resume.keys()
    detail = expert.get(INF).json()
    assert detail["conduites_leurres"] and detail["synonymes_diagnostic"]
    assert [h["version"] for h in detail["historique"]] == [1, 2]


# --- Correction ------------------------------------------------------------


def test_corriger_remet_a_verifier_et_refuse_une_version_perimee(client, bdd):
    expert = client("expert.infectio")
    cas = expert.get(INF).json()
    provenance = [{"champ": "motif", "statut": "ajoute", "auteur": "Quelqu'un d'autre", "source": None}]
    contenu = {**cas["contenu"], "constantes": [], "motif": "  Motif corrigé "}
    r = expert.patch(INF, json=correction(cas, provenance=provenance, contenu=contenu, commentaire="Relu"))
    assert r.status_code == 200
    corrige = r.json()
    assert (corrige["statut"], corrige["version"], corrige["motif"]) == ("a_verifier", 3, "Motif corrigé")
    assert corrige["rubriques_manquantes"] == ["antecedents_familiaux", "constantes"]
    assert corrige["provenance"][0]["auteur"] == "Expert infectiologie"
    assert corrige["conduites_leurres"] == cas["conduites_leurres"]
    dernier = corrige["historique"][-1]
    assert (dernier["action"], dernier["version"], dernier["commentaire"]) == ("correction", 3, "Relu")
    assert expert.get(INF).json() == corrige
    version = bdd.query(VersionCas).filter_by(cas_id="cas-inf-001", version=3).one()
    assert version.contenu == corrige["contenu"]

    message = "Ce cas a été modifié entre-temps. Rechargez-le avant d'enregistrer."
    for r in (expert.patch(INF, json=correction(cas)), expert.post(f"{INF}/validation", json=decision(2))):
        assert (r.status_code, r.json()) == (409, {"code": "version_perimee", "message": message})


def test_signe_les_provenances_modifiees_seulement(client, bdd):
    ancienne = {"champ": "motif", "statut": "ajoute", "auteur": "Autre expert", "source": None}
    absente = {"champ": "constantes", "statut": "absent", "auteur": None, "source": None}
    bdd.get(Cas, "cas-inf-001").provenance = [ancienne, absente]
    bdd.commit()
    expert = client("expert.infectio")
    envoyees = [ancienne, {**absente, "statut": "present", "auteur": "Usurpé"}]
    r = expert.patch(INF, json=correction(expert.get(INF).json(), provenance=envoyees)).json()
    assert [p["auteur"] for p in r["provenance"]] == ["Autre expert", None]


def test_modifie_leurres_et_synonymes(client):
    expert = client("expert.infectio")
    cas = expert.get(INF).json()
    r = expert.patch(INF, json=correction(cas, conduites_leurres=["Leurre un", "leurre UN", "Leurre deux"],
                                          synonymes_diagnostic=[])).json()
    assert (r["conduites_leurres"], r["synonymes_diagnostic"]) == (["Leurre un", "Leurre deux"], [])


def test_refuse_un_leurre_attendu_ou_un_synonyme_differentiel(client):
    expert = client("expert.infectio")
    cas = expert.get(INF).json()
    solution = cas["contenu"]["solution"]
    conduite, differentiel = solution["conduite_a_tenir"][2], solution["differentiels"][0]
    ajout = {**cas["contenu"], "solution": {**solution, "conduite_a_tenir": cas["conduites_leurres"][:1]}}
    for champ, modification in (
        ("conduites_leurres", {"conduites_leurres": [conduite.upper()]}),
        ("synonymes_diagnostic", {"synonymes_diagnostic": [f"Le {differentiel}"]}),
        ("conduites_leurres", {"contenu": ajout}),  # Un ancien leurre, inchangé, devient une conduite attendue.
    ):
        r = expert.patch(INF, json=correction(cas, **modification))
        assert erreur(r) == (422, "saisie_invalide")
        assert r.json()["message"].startswith(f"{champ} : ")
    assert expert.get(INF).json() == cas


# --- Validation ------------------------------------------------------------


def test_les_cas_livres_valides_peuvent_etre_revalides(client):
    for specialite in ("infectio", "cardio"):
        expert = client(f"expert.{specialite}")
        for cas in expert.get("/cases", params={"statut": "valide"}).json()["elements"]:
            version = expert.get(f"/cases/{cas['id']}").json()["version"]
            r = expert.post(f"/cases/{cas['id']}/validation", json=decision(version))
            assert (r.status_code, r.json()["statut"], r.json()["version"]) == (200, "valide", version)


def test_refuse_de_valider_un_cas_suspect_ou_incomplet_puis_l_accepte(client, bdd):
    expert = client("expert.infectio")
    cas = expert.get(SUSPECT).json()
    suspects = [c["id"] for c in cas["champs_suspects"]]

    def refus(version):
        r = expert.post(f"{SUSPECT}/validation", json=decision(version))
        assert erreur(r) == (422, "validation_impossible")
        return r.json()["message"]

    assert refus(1) == "Traitez tous les champs suspects avant de valider ce cas."
    vide = deepcopy(cas["contenu"])
    vide["solution"] |= {"explication": " ", "sources": []}
    r = expert.patch(SUSPECT, json=correction(cas, contenu=vide, champs_suspects_traites=suspects[:1]))
    assert r.json()["champs_suspects_restants"] == 1
    assert refus(2) == "Traitez tous les champs suspects avant de valider ce cas."
    expert.patch(SUSPECT, json=correction(cas, version=2, contenu=vide, champs_suspects_traites=suspects[1:]))
    assert refus(3) == "Pour valider ce cas, complétez : l'explication, au moins une source."

    expert.patch(SUSPECT, json=correction(cas, version=3))
    valide = expert.post(f"{SUSPECT}/validation", json=decision(4)).json()
    assert (valide["statut"], valide["version"], valide["champs_suspects_restants"]) == ("valide", 4, 0)
    assert valide["historique"][-1]["action"] == "validation"
    traces = [e.resultat for e in bdd.query(EvenementAudit).filter_by(action="validation").order_by("numero")]
    assert traces == ["refus", "refus", "refus", "succes"]


def test_refuse_de_valider_un_cas_injouable(client):
    expert = client("expert.infectio")
    cas = expert.get(INF).json()
    contenu = deepcopy(cas["contenu"])
    contenu["solution"] |= {"diagnostic": "", "conduite_a_tenir": [], "aides": ["", "", "", ""]}
    expert.patch(INF, json=correction(cas, contenu=contenu))
    r = expert.post(f"{INF}/validation", json=decision(3))
    assert erreur(r) == (422, "validation_impossible")
    for manque in ("le diagnostic", "les quatre aides", "la conduite à tenir"):
        assert manque in r.json()["message"]


def test_un_rejet_exige_un_motif(client):
    expert = client("expert.infectio")
    for vide in (None, "  "):
        r = expert.post(f"{INF}/validation", json=decision(2, "rejete", vide))
        assert erreur(r) == (422, "saisie_invalide")
        assert "Indiquez le motif du rejet." in r.json()["message"]
    r = expert.post(f"{INF}/validation", json=decision(2, "rejete", "À revoir")).json()
    assert (r["statut"], r["version"], r["historique"][-1]["commentaire"]) == ("rejete", 2, "À revoir")


# --- Écritures simultanées -------------------------------------------------


@pytest.fixture
def base_partagee(tmp_path):
    """Une vraie base sur disque : chaque session a sa connexion."""
    moteur = creer_moteur(f"sqlite:///{(tmp_path / 'cas.db').as_posix()}")
    Base.metadata.create_all(moteur)
    f = sessionmaker(moteur, expire_on_commit=False)
    with f() as s:
        amorcer(s, MOT_DE_PASSE)
    yield f
    moteur.dispose()


def _corriger(bdd, compte, cas):
    corps = correction(services_cas.detailler(bdd, cas))
    return lambda: services_cas.corriger(bdd, compte, cas, CorrectionCas.model_validate(corps))


def _decider(choix):
    saisie = DecisionCas.model_validate(decision(2, choix, "Motif"))
    return lambda bdd, compte, cas: lambda: services_cas.decider(bdd, compte, cas, saisie)


@pytest.mark.parametrize("gestes", [
    (_corriger, _corriger), (_decider("valide"), _decider("rejete")), (_decider("valide"), _corriger),
    (_corriger, _decider("valide")),
])
def test_une_seule_de_deux_ecritures_simultanees_reussit(base_partagee, gestes):
    barriere, resultats = threading.Barrier(2, timeout=20), []

    def ecrire(geste):
        with base_partagee() as bdd:
            compte = bdd.query(Compte).filter_by(identifiant_cle="expert.infectio").one()
            action = geste(bdd, compte, bdd.get(Cas, "cas-inf-001"))
            barriere.wait()  # Les deux ont lu le même état avant d'écrire.
            try:
                action()
                resultats.append("succes")
            except ErreurMetier as e:
                resultats.append(e.code)
            except Exception as e:  # Sans cela, l'échec d'un fil resterait invisible.
                resultats.append(repr(e))

    fils = [threading.Thread(target=ecrire, args=(g,)) for g in gestes]
    for fil in fils:
        fil.start()
    for fil in fils:
        fil.join()
    assert sorted(resultats) == ["succes", "version_perimee"]
    with base_partagee() as bdd:
        assert bdd.query(VersionCas).filter_by(cas_id="cas-inf-001").count() == 3
        assert bdd.query(EvenementAudit).count() == 1


# --- Incohérences et audit -------------------------------------------------


def test_suit_une_incoherence_dans_la_limite_de_la_specialite(client, bdd):
    infectio = client("expert.infectio")
    r = infectio.post(f"{INF}/issues", json=SIGNALEMENT)
    assert r.status_code == 201
    cree = r.json()
    assert (cree["statut"], cree["cas_code"], cree["reponse"]) == ("signalee", "INF-001", None)
    assert cree["auteur"] == "Expert infectiologie"
    assert infectio.get("/issues").json() == [cree] == client("admin").get("/issues").json()
    assert client("expert.cardio").get("/issues").json() == []

    ligne = bdd.get(Incoherence, cree["id"])
    ligne.transmise_le = ligne.signalee_le + timedelta(seconds=5)
    bdd.commit()
    assert [e["statut"] for e in infectio.get("/issues").json()[0]["etapes"]] == ["signalee", "transmise"]
    ligne.traitee_le, ligne.reponse = ligne.signalee_le + timedelta(seconds=9), "Dossier relu."
    bdd.commit()
    fin = infectio.get("/issues").json()[0]
    assert (fin["statut"], fin["reponse"], len(fin["etapes"])) == ("traitee", "Dossier relu.", 3)


def test_les_incoherences_recentes_viennent_d_abord(client, temps):
    expert = client("expert.infectio")
    for champ in ("motif", "symptomes"):
        expert.post(f"{INF}/issues", json={**SIGNALEMENT, "champ": champ})
        temps.avancer(seconds=1)
    assert [i["champ"] for i in expert.get("/issues").json()] == ["symptomes", "motif"]


def test_journalise_sans_donnee_de_patient(client, bdd):
    expert = client("expert.infectio")
    cas = expert.get(INF).json()
    expert.post(f"{INF}/issues", json=SIGNALEMENT)
    expert.get("/exports", params={"format": "csv"})
    expert.patch(INF, json=correction(cas, commentaire="Commentaire"))
    expert.post(f"{INF}/validation", json=decision(3))
    expert.post(f"{INF}/validation", json=decision(3, "rejete", "À revoir"))
    traces = [(e.acteur, e.role, e.action, e.cible, e.resultat) for e in bdd.query(EvenementAudit).order_by("numero")]
    attendues = [("retour", "INF-001"), ("export", "csv, 3 cas"), ("correction", "INF-001"),
                 ("validation", "INF-001"), ("rejet", "INF-001")]
    assert traces == [("expert.infectio", "expert", a, c, "succes") for a, c in attendues]


# --- Performance -----------------------------------------------------------


def test_reste_sous_trois_secondes_avec_mille_cas(client, bdd):
    modele = bdd.get(Cas, "cas-inf-001")
    champs = {c.key: getattr(modele, c.key) for c in Cas.__table__.columns}
    for n in range(1000):
        bdd.add(Cas(**champs | {"id": f"cas-{n}", "code": f"TST-{n:04}", "modifie_le": horloge.maintenant()}))
    bdd.commit()
    admin = client("admin")
    for chemin in ("/cases?taille=100", "/cases?recherche=paludisme&tri=pathologie", "/cases/cas-500"):
        debut = time.perf_counter()
        r = admin.get(chemin)
        duree = time.perf_counter() - debut
        print(f"{chemin} : {duree:.3f} s")
        assert r.status_code == 200 and duree < 3
