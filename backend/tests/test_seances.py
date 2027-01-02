import copy
import json
import re

import pytest

from app import horloge
from app.modeles import Cas, Compte, Observation, Seance, Specialite, nouvel_id
from app.routes import seances as routes
from app.sti.masque import masquer_diagnostic
from app.texte import normaliser

from .test_sti_factices import BONNES, CAS_LIVRES, TOUT_JUSTE, cas_factice, contenu_factice

SECRETS = re.compile(
    r"zeta|zêta|(?<!b)êta|thêta|kappa|iota|confidentiel|hypothese\"|poids|pertinen|indispensable|inutile|attendue"
    r"|leurre|solution|synonyme|source-|cas-1|gravit[eé]_|pathologie|analyse|score", re.IGNORECASE)


def installer(fabrique, *cas: dict) -> None:
    """Remplace les cas livrés par ceux du test."""
    with fabrique() as s:
        s.query(Cas).update({"statut": "rejete"})
        for c in cas:
            s.merge(Cas(**c, motif=c["contenu"]["motif"]))
        s.commit()


@pytest.fixture
def factice(fabrique):
    installer(fabrique, cas_factice())


class Joueur:
    """Client HTTP d'un apprenant, avec sa séance ouverte."""

    def __init__(self, http):
        self.http = http
        self.s = http.post("/sessions").json()

    def poster(self, suite: str, corps: dict | None = None):
        return self.http.post(f"/sessions/{self.s['id']}/{suite}", json=corps)

    def agir(self, type_: str, cible: str):
        return self.poster("actions", {"type": type_, "cible": cible})

    def dire(self, texte: str):
        return self.poster("messages", {"texte": texte})

    def examiner(self, *noms: str, liste: str = "examens"):
        for nom in noms:
            r = self.agir({"examens": "examen"}.get(liste, "examen_physique"), id_de(self.s[liste], nom))
            assert r.status_code == 200
        return r

    def conclure(self, reponse: dict, conduites: list[str]):
        ids = [id_de(self.s["conduites_proposees"], c) for c in conduites]
        return self.poster("diagnosis", {**reponse, "conduites": ids})


def id_de(liste: list[dict], nom: str) -> str:
    return next(e["id"] for e in liste if nom in (e.get("nom"), e.get("libelle")))


@pytest.fixture
def joueur(factice, client) -> Joueur:
    return Joueur(client("apprenant1"))


# --- Droits ----------------------------------------------------------------


def test_reserve_une_seance_a_son_proprietaire(joueur, client):
    autre, base = client("apprenant2"), f"/sessions/{joueur.s['id']}"
    reponses = [
        autre.get(base),
        autre.get(f"{base}/report"),
        autre.post(f"{base}/hints"),
        autre.post(f"{base}/messages", json={"texte": "Bonjour"}),
        autre.post(f"{base}/messages"),
        autre.post(f"{base}/actions", json={"type": "ajouter_hypothese", "cible": "Rhume"}),
        autre.post(f"{base}/actions", json={}),
        autre.post(f"{base}/diagnosis", json={}),
    ]
    assert [r.status_code for r in reponses] == [403] * 8
    assert reponses[-1].json() == {"code": "acces_refuse", "message": "Cette séance appartient à un autre apprenant."}


def test_reserve_les_routes_aux_apprenants(joueur, client):
    base = f"/sessions/{joueur.s['id']}"
    for role in ("expert.infectio", "admin"):
        c = client(role)
        reponses = [*(c.get(x) for x in ("/me/progress", "/diagnostics", base, f"{base}/report")),
                    c.post("/sessions"), c.post(f"{base}/hints"),
                    *(c.post(f"{base}/{x}", json={}) for x in ("actions", "messages", "diagnosis"))]
        assert {(r.status_code, r.json()["message"]) for r in reponses} == {
            (403, "Votre rôle ne permet pas cette action.")}
    assert client(None).get("/me/progress").status_code == 401
    assert client(None).post(f"{base}/diagnosis", json={}).status_code == 401


def test_rend_des_erreurs_lisibles_en_francais(joueur):
    assert joueur.poster("messages").status_code == 400
    r = joueur.poster("messages", {"texte": 3})
    assert (r.status_code, r.json()["code"]) == (422, "saisie_invalide")
    assert "invalide" in r.json()["message"]
    assert joueur.http.post(f"/sessions/{joueur.s['id']}/actions", json=[]).status_code == 400
    assert joueur.agir("tricher", "x").status_code == 422
    assert joueur.agir("examen", "inconnu").json() == {"code": "introuvable", "message": "Examen introuvable."}
    assert joueur.http.get("/sessions/inconnue").json() == {"code": "introuvable", "message": "Séance introuvable."}
    assert joueur.http.post("/sessions/inconnue/diagnosis", json={}).status_code == 404


# --- Séance ----------------------------------------------------------------


def test_ne_propose_que_des_cas_valides_et_reprend_la_seance_ouverte(fabrique, client):
    installer(fabrique, cas_factice(statut="a_verifier"))
    c = client("apprenant1")
    r = c.post("/sessions")
    assert (r.status_code, r.json()["code"]) == (409, "aucun_cas")
    assert c.get("/me/progress").json()["recommandation"] is None
    installer(fabrique, cas_factice())
    premiere, seconde = c.post("/sessions"), c.post("/sessions")
    assert [premiere.status_code, seconde.status_code] == [201, 200]
    assert seconde.json() == premiere.json() == c.get(f"/sessions/{premiere.json()['id']}").json()


def test_ecarte_un_cas_injouable_ou_d_une_specialite_inactive(fabrique, client):
    contenu = contenu_factice()
    contenu["solution"]["conduite_a_tenir"] = []
    installer(fabrique, cas_factice(contenu=contenu))
    assert client("apprenant1").post("/sessions").status_code == 409
    installer(fabrique, cas_factice())
    with fabrique() as s:
        s.get(Specialite, "infectiologie").active = False
        s.commit()
    assert client("apprenant1").post("/sessions").status_code == 409


def test_ne_revele_rien_de_la_solution_a_aucune_etape(joueur):
    vues = [joueur.s, joueur.http.get("/me/progress").json()]
    vues += [joueur.agir("examen_physique", e["id"]).json() for e in joueur.s["examens_physiques"]]
    vues += [joueur.agir("examen", e["id"]).json() for e in joueur.s["examens"]]
    for texte in ("Quel est le diagnostic ?", "Que ressentez-vous ?", "Est-ce grave ?", "La réponse ?"):
        vues.append(joueur.dire(texte).json())
    vues.append(joueur.agir("ajouter_hypothese", "Rhume").json())
    vues += [joueur.poster("hints").json() for _ in range(3)]
    vues.append(joueur.http.get(f"/sessions/{joueur.s['id']}").json())
    vues.append(joueur.http.get(f"/sessions/{joueur.s['id']}/report").json())
    for vue in vues:
        texte = json.dumps(vue, ensure_ascii=False).replace("donner le diagnostic", "")
        assert SECRETS.search(texte) is None


def test_montre_l_hypothese_saisie_puis_la_retire(joueur):
    vue = joueur.agir("ajouter_hypothese", "Syndrome zêta aigu").json()
    assert (vue["hypotheses"], vue["aide_suggeree"]) == (["Syndrome zêta aigu"], False)
    assert joueur.agir("ajouter_hypothese", " syndrome ZETA aigu ").json()["hypotheses"] == ["Syndrome zêta aigu"]
    assert joueur.agir("retirer_hypothese", "syndrome zeta aigu").json()["hypotheses"] == []
    for i in range(12):
        assert joueur.agir("ajouter_hypothese", f"Hypothèse {i}").status_code == 200
    assert joueur.agir("ajouter_hypothese", "De trop").json()["code"] == "trop_d_hypotheses"


def test_tu05_quatre_demandes_donnent_les_niveaux_1_a_4(joueur):
    assert joueur.poster("hints").json()["code"] == "aide_trop_tot"
    joueur.dire("Que ressentez-vous ?")
    for _ in range(4):
        vue = joueur.poster("hints").json()
    assert [(a["niveau"], a["type"]) for a in vue["aides"]] == [
        (1, "orientation"), (2, "focalisation"), (3, "interpretation"), (4, "explication")]
    assert vue["points_retires"] == 20
    r = joueur.poster("hints")
    assert (r.status_code, r.json()["code"]) == (409, "aides_epuisees")


def test_suggere_une_aide_apres_deux_erreurs_distinctes(joueur):
    inutile = id_de(joueur.s["examens"], "Bilan delta")

    def suggeree(*action) -> bool:
        return joueur.agir(*action).json()["aide_suggeree"]

    assert [suggeree("examen", inutile), suggeree("examen", inutile)] == [False, False]
    assert suggeree("ajouter_hypothese", "Rhume")
    assert not joueur.poster("hints").json()["aide_suggeree"]
    assert [suggeree("ajouter_hypothese", h) for h in ("Entorse", "Otite")] == [False, True]


def test_non_disponible_pour_un_resultat_absent_et_lecture_des_constantes(joueur):
    joueur.examiner("Mesure gamma")
    vue = joueur.examiner("Constantes", liste="examens_physiques").json()
    premiere = vue["decouvertes"][0]
    assert [premiere[c] for c in ("libelle", "valeur", "disponible")] == ["Mesure gamma", "Non disponible", False]
    assert sum(d["rubrique"] == "constantes" for d in vue["decouvertes"]) == 2


def test_garde_le_cas_tel_qu_il_etait_a_l_ouverture(joueur, fabrique):
    with fabrique() as s:
        cas = s.get(Cas, "cas-1")
        cas.contenu = {**copy.deepcopy(cas.contenu), "motif": "Changé"}
        s.commit()
    assert joueur.http.get(f"/sessions/{joueur.s['id']}").json()["cas"]["motif"] == "Malaise depuis hier"


# --- Concurrence -----------------------------------------------------------


def test_deux_ouvertures_simultanees_rendent_la_meme_seance(factice, fabrique, client, monkeypatch):
    choisir = routes._choisir

    def doubler(bdd, compte_id):
        choix = choisir(bdd, compte_id)
        monkeypatch.setattr(routes, "_choisir", choisir)
        client("apprenant1").post("/sessions")  # L'autre clic passe entre la lecture et l'écriture.
        return choix

    monkeypatch.setattr(routes, "_choisir", doubler)
    r = client("apprenant1").post("/sessions")
    with fabrique() as s:
        assert (r.status_code, r.json()["id"]) == (200, s.query(Seance).one().id)


def test_deux_actions_simultanees_la_seconde_est_refusee(joueur, monkeypatch):
    aider = routes.deroulement.aider

    def doubler(seance):
        monkeypatch.setattr(routes.deroulement, "aider", aider)
        assert joueur.poster("hints").status_code == 200
        aider(seance)

    joueur.dire("Que ressentez-vous ?")
    monkeypatch.setattr(routes.deroulement, "aider", doubler)
    r = joueur.poster("hints")
    assert (r.status_code, r.json()["code"]) == (409, "action_simultanee")
    assert len(joueur.http.get(f"/sessions/{joueur.s['id']}").json()["aides"]) == 1


def test_deux_conclusions_simultanees_ne_comptent_qu_une_fois(joueur, fabrique, monkeypatch):
    conclure = routes.deroulement.conclure

    def doubler(*arguments):
        monkeypatch.setattr(routes.deroulement, "conclure", conclure)
        assert joueur.conclure(TOUT_JUSTE, BONNES).status_code == 200
        return conclure(*arguments)

    monkeypatch.setattr(routes.deroulement, "conclure", doubler)
    assert joueur.conclure(TOUT_JUSTE, BONNES).status_code == 409
    with fabrique() as s:
        assert s.query(Observation).count() == 5


# --- Bilan -----------------------------------------------------------------


def test_tu02_tout_juste_avec_deux_aides_donne_90(joueur):
    joueur.examiner("Dosage alpha", "Imagerie bêta")
    joueur.poster("hints")
    joueur.poster("hints")
    rapport = f"/sessions/{joueur.s['id']}/report"
    r = joueur.http.get(rapport)
    assert (r.status_code, r.json()["code"]) == (409, "seance_en_cours")
    bilan = joueur.conclure(TOUT_JUSTE, BONNES).json()
    champs = ("score", "points_retires", "aides_utilisees", "classement", "erreurs")
    assert [bilan[c] for c in champs] == [90, 10, 2, "exact", []]
    assert joueur.http.get(rapport).json() == bilan
    assert bilan["reference"] == contenu_factice()["solution"]


def test_tu03_seul_le_diagnostic_juste_donne_40_et_releve_les_erreurs(joueur):
    joueur.examiner("Bilan delta")
    reponse = {**TOUT_JUSTE, "differentiels": [], "justification": "Une justification sans rapport utile."}
    bilan = joueur.conclure(reponse, ["Ne rien faire"]).json()
    assert bilan["score"] == 40
    assert [b["points"] for b in bilan["bareme"]] == [40, 0, 0, 0]
    assert [e["type"] for e in bilan["erreurs"]] == [
        "conclusion_prematuree", "differentiel_oublie", "examen_inutile", "signe_gravite_ignore"]


def test_les_regles_ponderees_expliquent_le_bilan(joueur):
    joueur.agir("ajouter_hypothese", "Maladie thêta")
    bilan = joueur.conclure({**TOUT_JUSTE, "diagnostic": "maladie eta", "differentiels": []}, BONNES).json()
    assert [(a["hypothese"], a["score"], a["proposee"]) for a in bilan["analyse"]] == [
        ("Syndrome zêta aigu", 3, False), ("Maladie thêta", 0, True), ("Maladie êta (forme lente)", -2, True)]
    assert bilan["bareme"][0]["commentaire"] == (
        "Ce diagnostic était à discuter, mais un autre explique mieux le tableau. Pour « Syndrome zêta aigu » : "
        "Indice secret iota. Contre « Maladie êta (forme lente) » : Indice secret iota.")


def test_l_aide_de_niveau_4_annule_le_diagnostic_et_le_raisonnement(joueur):
    joueur.examiner("Dosage alpha", "Imagerie bêta")
    for _ in range(4):
        joueur.poster("hints")
    bilan = joueur.conclure(TOUT_JUSTE, BONNES).json()
    apres = {m["competence"]: m["apres"] for m in bilan["maitrises"]}
    assert (bilan["score"], bilan["bareme"][0]["points"]) == (40, 0)
    assert apres["raisonnement"] < 0.2 < apres["choix_examens"]


def test_ne_descend_jamais_sous_zero(joueur):
    joueur.examiner("Bilan delta")
    joueur.poster("hints")
    faux = {**TOUT_JUSTE, "diagnostic": "Rhume", "differentiels": []}
    bilan = joueur.conclure(faux, ["Ne rien faire"]).json()
    assert (bilan["score"], bilan["classement"]) == (0, "faux")


def test_observe_l_interrogatoire_et_l_examen_physique_a_partir_de_60_pour_cent(joueur):
    for texte in ("Quel âge avez-vous ?", "Que ressentez-vous ?", "Avez-vous des allergies ?", "Fumez-vous ?",
                  "Quelle est la température ?"):
        joueur.dire(texte)
    joueur.examiner("Abdomen", "Peau", liste="examens_physiques")
    bilan = joueur.conclure(TOUT_JUSTE, BONNES).json()
    montees = [m["competence"] for m in bilan["maitrises"] if m["apres"] > m["avant"]]
    assert montees == ["interrogatoire", "examen_physique", "raisonnement", "conduite"]


def test_refuse_une_conduite_inconnue_et_toute_action_apres_la_conclusion(joueur):
    r = joueur.poster("diagnosis", {**TOUT_JUSTE, "conduites": ["inconnue"]})
    assert (r.status_code, r.json()["code"]) == (422, "conduite_inconnue")
    assert joueur.conclure(TOUT_JUSTE, BONNES).status_code == 200
    refus = [joueur.conclure(TOUT_JUSTE, BONNES), joueur.dire("Encore ?"), joueur.poster("hints"),
             joueur.agir("ajouter_hypothese", "Rhume")]
    assert {(r.status_code, r.json()["code"]) for r in refus} == {(409, "seance_terminee")}


def test_met_a_jour_la_progression_de_ce_seul_apprenant(factice, client):
    c = client("apprenant1")
    avant = c.get("/me/progress").json()
    assert {(m["palier"], m["observations"]) for m in avant["competences"]} == {("non_evalue", 0)}
    assert avant["recommandation"]["specialite"] == "Infectiologie"
    joueur = Joueur(c)
    assert c.get("/me/progress").json()["seance_en_cours"] == joueur.s["id"]
    joueur.conclure(TOUT_JUSTE, BONNES)
    apres = c.get("/me/progress").json()
    assert [(h["cas_code"], h["pathologie"]) for h in apres["historique"]] == [("TST-001", "Pathologie kappa")]
    assert apres["seance_en_cours"] is None
    assert len(apres["maitrises"]) == 5
    assert {"type": "conclusion_prematuree", "nombre": 1} in apres["erreurs"]
    assert client("apprenant2").get("/me/progress").json()["historique"] == []


# --- Diagnostics et cas livrés ---------------------------------------------


def test_diagnostics_tries_avec_ceux_des_cas_valides(fabrique, client):
    base = client("apprenant1").get("/diagnostics").json()
    attendus = {d for c in CAS_LIVRES for d in [c["contenu"]["solution"]["diagnostic"],
                                               *c["contenu"]["solution"]["differentiels"]]}
    assert set(base) == attendus
    assert len(base) == len(attendus)
    contenu = contenu_factice()
    contenu["solution"] |= {"diagnostic": "Écart fictif", "differentiels": ["dengue", " ", "Zone fictive"]}
    installer(fabrique, cas_factice(contenu=contenu), cas_factice(id="cas-2", code="TST-002", statut="a_verifier"))
    liste = client("apprenant1").get("/diagnostics").json()
    assert set(liste) - set(base) == {"Écart fictif", "Zone fictive"}
    assert liste.index("Dissection aortique") < liste.index("Écart fictif") < liste.index("Embolie pulmonaire")
    assert liste[-1] == "Zone fictive"


@pytest.mark.parametrize("cas", CAS_LIVRES, ids=lambda c: c["code"])
def test_la_reponse_de_reference_donne_100(cas, fabrique, client):
    with fabrique() as s:
        for c in s.query(Cas):
            c.statut = "valide" if c.id == cas["id"] else "rejete"
        s.commit()
    joueur = Joueur(client("apprenant1"))
    solution = cas["contenu"]["solution"]
    ouverture = normaliser(json.dumps(joueur.s, ensure_ascii=False))
    for nom in (solution["diagnostic"], cas["pathologie"], *cas["synonymes_diagnostic"]):
        assert normaliser(nom) not in ouverture

    joueur.examiner(*(e["nom"] for e in joueur.s["examens_physiques"]), liste="examens_physiques")
    examens = cas["contenu"]["examens_complementaires"]
    joueur.examiner(*(e["nom"] for e in examens if e["pertinence"] == "indispensable"))
    vue = joueur.dire("Quels sont vos symptômes ?").json()
    assert sum(d["rubrique"] == "symptomes" for d in vue["decouvertes"]) == len(cas["contenu"]["symptomes"])
    bilan = joueur.conclure(
        {"diagnostic": solution["diagnostic"], "differentiels": solution["differentiels"], "confiance": 4,
         "justification": "Arguments réunis au fil de la séance."},
        [masquer_diagnostic(c, cas) for c in solution["conduite_a_tenir"]],
    ).json()
    assert (bilan["score"], bilan["erreurs"]) == (100, [])
    assert bilan["analyse"][0]["hypothese"] == solution["diagnostic"]


def test_deux_apprenants_aux_lacunes_differentes_ouvrent_des_cas_differents(fabrique, client):
    installer(fabrique, *(cas_factice(id=i, code=i, pathologie=f"P-{i}") for i in ("b", "c")))
    competences = ("interrogatoire", "examen_physique", "choix_examens", "raisonnement", "conduite")
    with fabrique() as s:
        ancien = s.query(Cas).filter(Cas.statut == "rejete").first()
        for identifiant, faible, fort in (("apprenant1", "P-b", "P-c"), ("apprenant2", "P-c", "P-b")):
            compte = s.query(Compte).filter_by(identifiant=identifiant).one()
            passee = Seance(id=nouvel_id(), compte_id=compte.id, cas_id=ancien.id, statut="terminee",
                            commencee_le=horloge.maintenant(), cas_fige={}, etat={})
            s.add(passee)
            s.flush()
            s.add_all(
                Observation(compte_id=compte.id, seance_id=passee.id, competence=c, pathologie=p,
                            reussite=(c, p) != ("raisonnement", faible))
                for p in (fort, faible) for c in competences
            )
        s.commit()
    choisis = [client(a).post("/sessions").json()["cas"]["code"] for a in ("apprenant1", "apprenant2")]
    assert choisis == ["b", "c"]
