import re

from app.sti.apprenant import COMPETENCES
from app.sti.tuteur import aide_suggeree, aide_suivante, choisir_cas

from .test_sti_factices import cas_factice, contenu_factice

TROIS = [
    cas_factice(id="a", code="A", pathologie="PA"),
    cas_factice(id="b", code="B", pathologie="PB"),
    cas_factice(id="c", code="C", pathologie="PC"),
    cas_factice(id="d", code="D", pathologie="PD", statut="a_verifier"),
]


def obs(competence: str, pathologie: str, reussite: bool) -> dict:
    return {"competence": competence, "pathologie": pathologie, "reussite": reussite}


def autres_reussies(sauf: str, pathologie: str) -> list[dict]:
    return [obs(c, pathologie, True) for c in COMPETENCES if c != sauf]


def test_tu04_cible_la_competence_la_plus_faible_avec_un_cas_valide_non_vu():
    choix = choisir_cas(TROIS, [*autres_reussies("conduite", "PA"), obs("conduite", "PA", False)], ["a"])
    assert choix["competence"] == "conduite"
    assert choix["cas"]["id"] in ("b", "c")
    assert "la conduite à tenir" in choix["raison"]
    assert not re.search("P[ABCD]", choix["raison"])


def test_tu04_deux_apprenants_aux_lacunes_differentes_recoivent_des_cas_differents():
    def lacune(faible: str, fort: str) -> list[dict]:
        return [*(obs(c, fort, True) for c in COMPETENCES), *autres_reussies("raisonnement", faible),
                obs("raisonnement", faible, False)]

    assert choisir_cas(TROIS, lacune("PB", "PC"), [])["cas"]["id"] == "b"
    assert choisir_cas(TROIS, lacune("PC", "PB"), [])["cas"]["id"] == "c"


def test_adapte_la_difficulte_a_la_maitrise():
    niveaux = [cas_factice(id=f"n{d}", code=f"N{d}", difficulte=d) for d in (1, 2, 3)]
    choix = [choisir_cas(niveaux, [obs(c, "X", True) for c in COMPETENCES] * n, []) for n in (0, 1, 3)]
    assert [c["cas"]["difficulte"] for c in choix] == [1, 2, 3]


def test_se_replie_sur_un_cas_recent_s_il_ne_reste_rien_d_autre():
    assert choisir_cas(TROIS[:1], [], ["a"])["cas"]["id"] == "a"
    assert choisir_cas(TROIS[:2], [], ["b", "a"])["cas"]["id"] == "a"
    assert choisir_cas(TROIS[3:], [], []) is None


def test_ecarte_les_cas_valides_qui_bloqueraient_la_seance():
    def sans(**champs) -> dict:
        contenu = contenu_factice()
        contenu["solution"] |= champs
        return cas_factice(id="x", code="0", contenu=contenu)

    for trou in ({"diagnostic": " "}, {"aides": ["a", "b", "c", ""]}, {"conduite_a_tenir": []}):
        assert choisir_cas([sans(**trou)], [], []) is None
        assert choisir_cas([sans(**trou), TROIS[0]], [], [])["cas"]["id"] == "a"


def test_tu05_les_aides_progressent_puis_s_epuisent():
    textes = ["un", "deux", "trois", "quatre"]
    donnees = [aide_suivante(n, textes) for n in range(5)]
    assert [a and (a["niveau"], a["type"], a["texte"]) for a in donnees] == [
        (1, "orientation", "un"), (2, "focalisation", "deux"), (3, "interpretation", "trois"),
        (4, "explication", "quatre"), None,
    ]
    assert [aide_suggeree(0, 1), aide_suggeree(0, 2), aide_suggeree(4, 5)] == [False, True, False]
