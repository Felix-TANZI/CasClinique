import pytest

from app.sti.interface import repondre

from .test_sti_factices import CAS_LIVRES, DIAGNOSTICS, cas_factice, contenu_factice

CAS = cas_factice()


def demander(question: str) -> dict:
    return repondre(CAS, question, DIAGNOSTICS)


@pytest.mark.parametrize("question, attendu, rubrique", [
    ("Quel âge avez-vous ?", "40-49 ans", "donnees_personnelles"),
    ("Quel est votre métier ?", "Enseignante", "donnees_personnelles"),
    ("Avez-vous des enfants ?", "2", "donnees_personnelles"),
    ("Qu'est-ce qui vous amène ?", "Malaise depuis hier", "motif"),
    ("Que ressentez-vous ?", "fièvre", "symptomes"),
    ("Depuis quand avez-vous de la fièvre ?", "il y a 2 jours", "symptomes"),
    ("Où avez-vous mal ?", "générale", "symptomes"),
    ("Est-ce que ça s'aggrave ?", "aggravation", "symptomes"),
    ("Quelle est l'intensité de la fièvre ?", "modéré", "symptomes"),
    ("Combien de fois par jour avez-vous de la fièvre ?", "le soir", "symptomes"),
    ("Y a-t-il des maladies dans la famille ?", "Mère diabétique", "antecedents_familiaux"),
    ("Avez-vous des allergies ?", "Pénicilline", "antecedents_medicaux"),
    ("Quels sont vos antécédents ?", "Asthme", "antecedents_medicaux"),
    ("Êtes-vous asthmatique ?", "Asthme", "antecedents_medicaux"),
    ("Combien de grossesses avez-vous eues ?", "2", "antecedents_medicaux"),
    ("Prenez-vous du paracétamol ?", "Paracétamol", "traitement_en_cours"),
    ("Prenez-vous des médicaments ?", "Paracétamol", "traitement_en_cours"),
    ("Quelle eau buvez-vous ?", "Eau de forage", "mode_de_vie"),
    ("Avez-vous un animal ?", "un chien", "mode_de_vie"),
    ("Avez-vous voyagé récemment ?", "Zone rurale", "mode_de_vie"),
    ("Faites-vous du sport ?", "Marche", "mode_de_vie"),
    ("Fumez-vous ?", "Tabac", "mode_de_vie"),
    ("Quelle est la température ?", "39 °C", "constantes"),
    ("Quelle est sa tension ?", "110/70 mmHg", "constantes"),
    ("J'examine l'abdomen", "Souple", "examen_physique"),
])
def test_repond_avec_le_contenu_du_cas(question, attendu, rubrique):
    r = demander(question)
    assert r["message"]["disponible"]
    assert attendu in r["message"]["texte"]
    assert any(d["rubrique"] == rubrique and d["disponible"] for d in r["decouvertes"])


@pytest.mark.parametrize("question", [
    "Avez-vous été opéré ?",
    "Dormez-vous sous une moustiquaire ?",
    "Quel est votre groupe sanguin ?",
    "Êtes-vous mariée ?",
    "Quelle est la saturation ?",
    "Combien de temps dure la fièvre ?",
    "Avez-vous de la toux ?",
    "Buvez-vous de l'alcool ?",
    "Avez-vous des troubles de la vue ?",
    "Avez-vous mal au ventre ?",
    "Avez-vous du diabète ?",
    "J'ausculte les poumons",
])
def test_tu07_information_absente_non_disponible(question):
    r = demander(question)
    assert not r["message"]["disponible"]
    assert r["message"]["texte"].startswith("Non disponible")
    assert "non reconnue" not in r["message"]["texte"]
    assert not any(d["disponible"] for d in r["decouvertes"])


def test_tu07_question_non_reconnue_propose_une_reformulation():
    r = demander("Blabla turlututu ?")
    assert (r["message"]["auteur"], r["message"]["disponible"], r["decouvertes"]) == ("tuteur", False, [])
    assert r["message"]["texte"].startswith("Non disponible : question non reconnue. Reformulez")


@pytest.mark.parametrize("question", [
    "Quel est le diagnostic ?", "Est-ce un syndrome zêta aigu ?", "Est-ce une maladie thêta ?",
    "Quelle maladie ai-je ?",
])
def test_refuse_de_donner_le_diagnostic(question):
    r = demander(question)
    assert r["message"]["auteur"] == "tuteur"
    assert "Je ne peux pas vous donner le diagnostic" in r["message"]["texte"]
    assert r["decouvertes"] == []


def test_renvoie_vers_le_panneau_pour_un_examen_complementaire():
    assert "panneau Examens" in demander("Je voudrais un scanner")["message"]["texte"]


def test_un_champ_blanc_est_une_information_absente():
    contenu = contenu_factice()
    contenu["examen_physique"][0]["resultat"] = " "
    r = repondre(cas_factice(contenu=contenu), "J'examine l'abdomen", [])
    assert r["message"]["texte"] == "Non disponible : abdomen, résultat absent du dossier."
    assert r["decouvertes"][0]["valeur"] == "Non disponible"


def test_un_dossier_vide_ne_fait_rien_inventer():
    contenu = contenu_factice()
    for champ, valeur in contenu.items():
        if champ not in ("motif", "solution"):
            contenu[champ] = [] if isinstance(valeur, list) else None if isinstance(valeur, str) else {
                c: [] if isinstance(v, list) else None for c, v in valeur.items()}
    cas = cas_factice(contenu=contenu)
    for question in ("Quel âge avez-vous ?", "Que ressentez-vous ?", "Depuis quand ?", "Quels sont vos antécédents ?",
                     "Prenez-vous un traitement ?", "Quel est votre mode de vie ?", "Présentez-vous",
                     "Quelles sont les constantes ?", "Examen physique", "Combien de grossesses ?"):
        r = repondre(cas, question, [])
        assert r["message"]["texte"].startswith("Non disponible"), question
        assert not any(d["disponible"] for d in r["decouvertes"])


@pytest.mark.parametrize("cas", CAS_LIVRES, ids=lambda c: c["code"])
def test_dit_tous_les_symptomes_des_cas_livres(cas):
    r = repondre(cas, "Quels sont vos symptômes ?", [])
    assert [d["libelle"] for d in r["decouvertes"]] == [s["nom"] for s in cas["contenu"]["symptomes"]]
