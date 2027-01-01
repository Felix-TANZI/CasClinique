import pytest

from app.dossier import rubriques_manquantes
from app.sti.expert import (
    arrondir,
    classer,
    est_jouable,
    evaluer_hypotheses,
    points_avec_retrait,
    signes_ignores,
    signes_presents,
)
from app.sti.masque import masquer_diagnostic
from app.sti.melange import melanger
from app.texte import cle, normaliser

from .test_sti_factices import CAS_LIVRES, cas_factice, contenu_factice

CAS = cas_factice()
chaque_cas = pytest.mark.parametrize("cas", CAS_LIVRES, ids=lambda c: c["code"])


def test_tu06_classe_un_diagnostic_exact_un_differentiel_puis_un_faux():
    saisies = ["  SYNDROME zeta, aigu ", "Zêta aigu", "maladie eta", "Rhume", "Zêta"]
    assert [classer(s, CAS) for s in saisies] == ["exact", "exact", "differentiel", "faux", "faux"]


def test_ignore_accents_casse_ponctuation_et_articles():
    assert normaliser("Œdème, À l'Effort !") == "oedeme a l effort"
    assert cle("Fièvre de la typhoïde") == cle("fievre typhoide")


def test_retire_une_part_par_mauvais_choix_sans_passer_sous_zero():
    assert points_avec_retrait(20, 4, 4, 0) == 20
    assert points_avec_retrait(20, 4, 3, 1) == 10
    assert points_avec_retrait(20, 2, 1, 3) == 0
    assert points_avec_retrait(20, 0, 0, 1) == 15


def test_arrondit_comme_javascript():
    assert [arrondir(v) for v in (0.25, 86.25, 0.35, -0.25, 13.333)] == [0.3, 86.3, 0.3, -0.3, 13.3]
    assert arrondir(20 / 3, 2) == 6.67


def test_melange_stable_sans_regrouper_les_bonnes_reponses_en_tete():
    elements = ["b1", "b2", "f1", "f2"]

    def bonne(e):
        return e.startswith("b")

    ordres = set()
    for i in range(200):
        ordre = melanger(f"graine-{i}", elements, str, bonne)
        assert melanger(f"graine-{i}", elements, str, bonne) == ordre
        assert sorted(ordre) == elements
        assert not all(map(bonne, ordre[:2]))
        ordres.add(tuple(ordre))
    assert len(ordres) > 10


def test_masque_le_diagnostic_avant_la_conclusion():
    assert masquer_diagnostic("Éviter ceci dans le syndrome zêta aigu.", CAS) == "Éviter ceci dans cette maladie."
    assert masquer_diagnostic("Signes de pathologie kappa", CAS) == "Signes de cette maladie"
    assert masquer_diagnostic("Forme d'zêta aigu", CAS) == "Forme de cette maladie"
    assert masquer_diagnostic("Traiter sans délai", CAS) == "Traiter sans délai"


def test_ne_retient_que_les_signes_affirmes():
    assert [s["signe"] for s in signes_presents(CAS)] == ["Trouble de la conscience"]


def test_signale_un_signe_ni_explore_ni_mentionne():
    assert signes_ignores(CAS, [], "Rien à signaler") == ["Trouble de la conscience"]
    assert signes_ignores(CAS, ["symptomes-1-debut"], "") == []
    assert signes_ignores(CAS, [], "La conscience est altérée") == []
    assert len(signes_ignores(CAS, ["symptomes-0"], "")) == 1


def test_signes_de_gravite_des_cas_livres():
    signes = {c["code"]: [s["signe"] for s in signes_presents(c)] for c in CAS_LIVRES}
    assert signes["INF-001"] == signes["INF-002"] == signes["CAR-002"] == []
    assert "Trouble de la conscience" in signes["INF-003"]
    assert "Convulsion" in signes["CAR-003"]


# --- Règles pondérées ------------------------------------------------------


def test_evalue_les_hypotheses_par_somme_ponderee():
    analyse = evaluer_hypotheses(CAS, ["zeta aigu", "Rhume"])
    assert analyse[0] == {
        "hypothese": "Syndrome zêta aigu", "score": 3, "pour": [{"indice": "Indice secret iota", "poids": 3}],
        "contre": [], "proposee": True,
    }
    assert [(a["hypothese"], a["score"], a["proposee"]) for a in analyse[1:]] == [
        ("Maladie thêta", 0, False), ("Maladie êta (forme lente)", -2, False),
    ]
    assert analyse[2]["contre"] == [{"indice": "Indice secret iota", "poids": -2}]


@chaque_cas
def test_le_diagnostic_retenu_a_le_meilleur_score(cas):
    solution = cas["contenu"]["solution"]
    premier, second, *_ = evaluer_hypotheses(cas, [])
    assert premier["hypothese"] == solution["diagnostic"]
    assert premier["score"] > second["score"]


# --- Cas livrés ------------------------------------------------------------


@chaque_cas
def test_reconnait_sa_reference_et_ses_rubriques(cas):
    solution = cas["contenu"]["solution"]
    assert {classer(n, cas) for n in [solution["diagnostic"], *cas["synonymes_diagnostic"]]} == {"exact"}
    assert {classer(n, cas) for n in solution["differentiels"]} == {"differentiel"}
    assert rubriques_manquantes(cas["contenu"]) == cas["rubriques_manquantes"]
    assert est_jouable(cas["contenu"]) == []


def test_est_jouable_dit_ce_qui_manque():
    contenu = contenu_factice()
    assert est_jouable(contenu) == []
    contenu["solution"] |= {"diagnostic": " ", "conduite_a_tenir": ["…"], "aides": ["a", "b", "c", " "],
                            "explication": "", "sources": []}
    assert est_jouable(contenu) == [
        "le diagnostic", "la conduite à tenir", "les quatre aides", "l'explication", "au moins une source",
    ]
