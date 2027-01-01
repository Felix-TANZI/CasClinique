"""Transposition des tests de connexion, de droits et d'administration d'api.test.ts, et ajouts."""

import re
from datetime import datetime, timedelta

import pytest

from app import horloge, securite
from app import services_comptes as services
from app.erreurs import ErreurMetier
from app.modeles import Compte, EvenementAudit, Jeton, Specialite

from .conftest import MOT_DE_PASSE

NOUVEAU = {
    "identifiant": "nouveau", "nom_affiche": "Nouveau", "role": "apprenant", "specialite_id": None,
    "mot_de_passe": "douze-caracteres",
}


@pytest.fixture(autouse=True)
def essais_vides():
    services.essais.vider()
    yield
    services.essais.vider()


@pytest.fixture
def id_de(bdd):
    return lambda identifiant: bdd.query(Compte.id).filter_by(identifiant_cle=identifiant).scalar()


def connecter(c, identifiant, mot_de_passe=MOT_DE_PASSE):
    return c.post("/auth/login", json={"identifiant": identifiant, "mot_de_passe": mot_de_passe})


def verdict(r):
    return r.status_code, r.json()["code"]


# --- Connexion -------------------------------------------------------------


def test_meme_refus_et_meme_calcul_pour_inconnu_mauvais_mot_de_passe_et_inactif(client, id_de, monkeypatch):
    admin, anonyme = client("admin"), client(None)
    admin.patch(f"/users/{id_de('apprenant2')}", json={"actif": False})
    calculs, verifier = [], securite.verifier
    monkeypatch.setattr(securite, "verifier", lambda e, m: calculs.append(e[:9]) or verifier(e, m))
    refus = [connecter(anonyme, "personne"), connecter(anonyme, "apprenant1", "erreur"),
             connecter(anonyme, "apprenant2")]
    assert [r.status_code for r in refus] == [401, 401, 401]
    assert refus[0].json() == refus[1].json() == refus[2].json() == {
        "code": "identifiants_invalides", "message": "Identifiant ou mot de passe incorrect.",
    }
    assert calculs == ["$argon2id"] * 3
    audit = admin.get("/audit", params={"action": "connexion"})
    assert [e["resultat"] for e in audit.json()["elements"]] == ["refus"] * 3
    assert [e["acteur"] for e in audit.json()["elements"]] == ["apprenant2", "apprenant1", "inconnu"]
    assert "personne" not in audit.text


def test_session_de_30_minutes_fermee_par_la_deconnexion(client, temps, bdd):
    c = client(None)
    avant = horloge.maintenant()
    r = connecter(c, "  APPRENANT1 ")
    assert r.status_code == 200
    corps = r.json()
    assert corps["utilisateur"]["identifiant"] == "apprenant1" and corps["utilisateur"]["derniere_connexion"]
    duree = datetime.fromisoformat(corps["expire_le"]) - avant
    assert timedelta(minutes=30) - timedelta(milliseconds=1) <= duree < timedelta(minutes=31)
    assert corps["jeton"] not in {j.jti for j in bdd.query(Jeton)}
    entetes = {"Authorization": f"Bearer {corps['jeton']}"}
    assert c.get("/me", headers=entetes).json() == corps["utilisateur"]
    temps.avancer(minutes=31)
    assert verdict(c.get("/me", headers=entetes)) == (401, "non_connecte")

    autre = client("apprenant1")
    r = autre.post("/auth/logout")
    assert (r.status_code, r.content) == (204, b"")
    assert autre.get("/me").status_code == 401


@pytest.mark.parametrize("entetes", [{}, {"Authorization": "Bearer faux"}, {"Authorization": "Basic x"}])
def test_deconnexion_sans_jeton_valide(client, entetes):
    assert client(None).post("/auth/logout", headers=entetes).status_code == 204


def test_la_desactivation_ferme_aussitot_les_sessions(client, id_de, bdd):
    admin, apprenant, autre = client("admin"), client("apprenant1"), client("apprenant2")
    url = f"/users/{id_de('apprenant1')}"
    assert admin.patch(url, json={"actif": False}).json()["actif"] is False
    assert apprenant.get("/me").status_code == 401
    assert bdd.query(Jeton).filter_by(compte_id=id_de("apprenant1")).count() == 0
    admin.patch(url, json={"actif": True})
    assert apprenant.get("/me").status_code == 401  # Réactiver le compte ne rouvre pas l'ancienne session.
    assert autre.get("/me").status_code == 200


def test_aucun_mot_de_passe_conserve_ni_renvoye(client, bdd):
    assert all(c.empreinte.startswith("$argon2id$") and MOT_DE_PASSE not in c.empreinte for c in bdd.query(Compte))
    assert not re.search("empreinte|argon2|identifiant_cle", client("admin").get("/users").text)


def test_connexion_mal_formee(client):
    c = client(None)
    assert verdict(c.post("/auth/login")) == (400, "requete_invalide")
    assert verdict(c.post("/auth/login", json=[])) == (400, "requete_invalide")
    assert verdict(c.post("/auth/login", content="{", headers={"Content-Type": "application/json"})) == (
        400, "json_invalide",
    )
    assert verdict(connecter(c, "  ")) == (422, "saisie_invalide")


# --- Limite des essais -----------------------------------------------------


@pytest.mark.parametrize("identifiant", ["apprenant1", "personne"])
def test_cinq_echecs_bloquent_un_quart_d_heure(client, temps, bdd, identifiant):
    c = client(None)
    assert [connecter(c, identifiant, "erreur").status_code for _ in range(5)] == [401] * 5
    r = connecter(c, identifiant.upper())
    assert r.status_code == 429
    assert r.json() == {"code": "trop_d_essais", "message": "Trop d'essais de connexion. Réessayez dans 15 minutes."}
    assert bdd.query(EvenementAudit).filter_by(resultat="refus").count() == 5
    assert connecter(c, "apprenant2").status_code == 200
    temps.avancer(minutes=16)
    assert connecter(c, identifiant).status_code == (200 if identifiant == "apprenant1" else 401)


def test_une_connexion_reussie_remet_le_compteur_a_zero(client):
    c = client(None)
    for _ in range(2):
        assert [connecter(c, "apprenant1", "erreur").status_code for _ in range(4)] == [401] * 4
        assert connecter(c, "apprenant1").status_code == 200


def test_la_memoire_du_limiteur_est_bornee():
    limiteur = services.LimiteurEssais(maximum=1, taille=2)
    for cle in "abc":
        limiteur.reserver(cle)
    assert len(limiteur._essais) == 2
    limiteur.reserver("a")  # La plus ancienne clé avait été oubliée.
    with pytest.raises(ErreurMetier):
        limiteur.reserver("c")


# --- Droits ----------------------------------------------------------------


def test_chaque_route_est_refusee_aux_roles_non_prevus(client):
    for identifiant in ("apprenant1", "expert.infectio"):
        c = client(identifiant)
        reponses = [c.get("/users"), c.get("/audit"), c.post("/users", json={}), c.post("/specialties", json={}),
                    c.patch("/users/x", json={}), c.patch("/specialties/infectiologie", json={})]
        assert [verdict(r) for r in reponses] == [(403, "acces_refuse")] * 6
        assert reponses[0].json()["message"] == "Votre rôle ne permet pas cette action."
        assert c.get("/me").status_code == c.get("/specialties").status_code == 200
    anonyme = client(None)
    for chemin in ("/me", "/users", "/specialties", "/audit"):
        r = anonyme.get(chemin)
        assert verdict(r) == (401, "non_connecte")
        assert r.json()["message"] == "Votre session a expiré. Reconnectez-vous."


# --- Comptes ---------------------------------------------------------------


def test_creer_et_modifier_un_compte(client):
    admin = client("admin")
    cree = admin.post("/users", json=NOUVEAU)
    assert cree.status_code == 201
    compte = cree.json()
    assert re.fullmatch(r"[\w-]{1,80}", compte["id"])
    assert compte == {"id": compte["id"], "identifiant": "nouveau", "nom_affiche": "Nouveau", "role": "apprenant",
                      "specialite_id": None, "actif": True, "derniere_connexion": None}
    r = admin.post("/users", json={**NOUVEAU, "identifiant": "NOUVEAU"})
    assert (r.status_code, r.json()) == (
        409, {"code": "identifiant_pris", "message": "Cet identifiant est déjà utilisé."},
    )
    url = f"/users/{compte['id']}"
    assert verdict(admin.patch(url, json={"role": "expert"})) == (422, "specialite_requise")
    r = admin.patch(url, json={"role": "expert", "specialite_id": "cardiologie"})
    assert (r.json()["role"], r.json()["specialite_id"]) == ("expert", "cardiologie")
    # Champ absent : inchangé. Champ nul : effacé, donc refusé pour un expert.
    assert admin.patch(url, json={"nom_affiche": "Autre nom"}).json()["specialite_id"] == "cardiologie"
    assert verdict(admin.patch(url, json={"specialite_id": None})) == (422, "specialite_requise")
    assert verdict(admin.patch(url, json={"specialite_id": "inconnue"})) == (422, "specialite_inconnue")
    assert admin.patch(url, json={"role": "apprenant"}).json()["specialite_id"] is None
    assert connecter(client(None), "nouveau", NOUVEAU["mot_de_passe"]).status_code == 200


def test_expert_sans_specialite_refuse(client, bdd):
    admin = client("admin")
    r = admin.post("/users", json={**NOUVEAU, "role": "expert"})
    assert (r.status_code, r.json()) == (
        422, {"code": "saisie_invalide", "message": "specialite_id : Un expert doit avoir une spécialité."},
    )
    r = admin.post("/users", json={**NOUVEAU, "role": "expert", "specialite_id": "inconnue"})
    assert verdict(r) == (422, "specialite_inconnue")
    assert verdict(admin.post("/users", json={**NOUVEAU, "mot_de_passe": "court"})) == (422, "saisie_invalide")
    assert bdd.query(Compte).count() == 5


@pytest.mark.parametrize("champ", ["nom_affiche", "role", "actif"])
def test_un_champ_obligatoire_ne_peut_pas_etre_nul(client, id_de, champ):
    r = client("admin").patch(f"/users/{id_de('apprenant1')}", json={champ: None})
    assert verdict(r) == (422, "saisie_invalide")


def test_compte_inconnu(client):
    r = client("admin").patch("/users/inconnu", json={})
    assert (r.status_code, r.json()) == (404, {"code": "introuvable", "message": "Compte introuvable."})


def test_un_administrateur_ne_peut_ni_se_desactiver_ni_se_retrograder(client, id_de):
    admin, url = client("admin"), f"/users/{id_de('admin')}"
    assert verdict(admin.patch(url, json={"actif": False})) == (409, "propre_compte")
    assert verdict(admin.patch(url, json={"role": "apprenant"})) == (409, "propre_compte")
    assert admin.patch(url, json={"nom_affiche": "Administration"}).json()["nom_affiche"] == "Administration"


def test_creations_simultanees_du_meme_identifiant(client, fabrique, monkeypatch):
    """Un autre compte prend l'identifiant pendant le calcul Argon2, donc après la vérification."""
    admin, hacher = client("admin"), securite.hacher

    def doubler(mot_de_passe):
        with fabrique() as s:
            s.add(Compte(identifiant="Nouveau", identifiant_cle="nouveau", nom_affiche="Premier", role="apprenant",
                         empreinte="x"))
            s.commit()
        return hacher(mot_de_passe)

    monkeypatch.setattr(securite, "hacher", doubler)
    assert verdict(admin.post("/users", json=NOUVEAU)) == (409, "identifiant_pris")
    assert [u["nom_affiche"] for u in admin.get("/users").json() if u["identifiant"] == "Nouveau"] == ["Premier"]


# --- Spécialités -----------------------------------------------------------


def test_gerer_les_specialites_et_masquer_leurs_pathologies(client):
    admin, apprenant = client("admin"), client("apprenant1")
    cree = admin.post("/specialties", json={"nom": "Pédiatrie", "pathologies": ["Une", "une"]})
    assert (cree.status_code, cree.json()) == (
        201, {"id": "pediatrie", "nom": "Pédiatrie", "pathologies": ["Une"], "nombre_cas": 0, "active": True},
    )
    r = admin.post("/specialties", json={"nom": "pediatrie", "pathologies": []})
    assert (r.status_code, r.json()) == (
        409, {"code": "specialite_existante", "message": "Une spécialité porte déjà ce nom."},
    )
    liste = admin.get("/specialties").json()
    assert sum(s["nombre_cas"] for s in liste) == 6 and any(s["pathologies"] for s in liste)
    masquee = apprenant.get("/specialties").json()
    assert masquee == [{**s, "pathologies": []} for s in liste]
    assert admin.get("/specialties").json() == liste  # Le masque n'a rien effacé.


def test_modifier_une_specialite(client):
    admin, url = client("admin"), "/specialties/infectiologie"
    avant = next(s for s in admin.get("/specialties").json() if s["id"] == "infectiologie")
    assert admin.patch(url, json={"active": False}).json() == {**avant, "active": False}
    assert admin.patch(url, json={"nom": "INFECTIOLOGIE"}).json()["nom"] == "INFECTIOLOGIE"
    assert verdict(admin.patch(url, json={"nom": "Cardiologie"})) == (409, "specialite_existante")
    assert admin.patch(url, json={"pathologies": []}).json()["pathologies"] == []
    assert verdict(admin.patch(url, json={"nom": None})) == (422, "saisie_invalide")
    assert admin.patch("/specialties/inconnue", json={}).json()["message"] == "Spécialité introuvable."


def test_identifiant_de_specialite_court_et_unique(client):
    admin = client("admin")
    ids = [admin.post("/specialties", json={"nom": "œ" * 59 + fin, "pathologies": []}).json()["id"] for fin in "ab"]
    assert ids[0] == "oe" * 30 and ids[1] != ids[0]
    assert all(re.fullmatch(r"[\w-]{1,60}", i) for i in ids)


def test_creations_simultanees_de_la_meme_specialite(client, monkeypatch, bdd):
    monkeypatch.setattr(services, "_exiger_nom_libre", lambda *_: set())
    r = client("admin").post("/specialties", json={"nom": "Cardiologie", "pathologies": []})
    assert verdict(r) == (409, "specialite_existante")
    assert bdd.query(Specialite).count() == 2


# --- Audit -----------------------------------------------------------------


def test_audit_pagine_du_plus_recent_au_plus_ancien(client):
    admin = client("admin")
    connecter(client(None), "admin")
    admin.post("/users", json=NOUVEAU)
    admin.post("/specialties", json={"nom": "Pédiatrie", "pathologies": ["Rougeole"]})
    r = admin.get("/audit")
    page = r.json()
    assert (page["total"], page["page"]) == (3, 1)
    assert [(e["action"], e["cible"]) for e in page["elements"]] == [
        ("specialite", "pediatrie"), ("compte", "nouveau"), ("connexion", "session"),
    ]
    assert all(isinstance(e["id"], str) and e["acteur"] == "admin" and e["resultat"] == "succes"
               for e in page["elements"])
    assert not re.search("douze|Rougeole|" + MOT_DE_PASSE, r.text)
    suite = admin.get("/audit", params={"taille": "2", "page": "2"}).json()
    assert (suite["elements"], suite["page"], suite["total"]) == (page["elements"][2:], 2, 3)
    assert admin.get("/audit?action=&page=&taille=").json() == page
    assert admin.get("/audit", params={"action": "compte"}).json()["total"] == 1


@pytest.mark.parametrize("filtre", ["page=0", "taille=101", "taille=x", "action=autre", "page=" + "9" * 30])
def test_filtre_d_audit_invalide(client, filtre):
    assert verdict(client("admin").get(f"/audit?{filtre}")) == (422, "saisie_invalide")
