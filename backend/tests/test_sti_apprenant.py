import pytest

from app.sti.apprenant import P_INITIALE, POINT_FIXE_BAS, actualiser, mesurer, palier, suivre


def test_tu01_une_reussite_puis_un_echec():
    monte = actualiser(P_INITIALE, True)
    baisse = actualiser(monte, False)
    assert 0 < P_INITIALE < monte < 1
    assert 0 < baisse < monte


@pytest.mark.parametrize("suite, attendue", [
    ([True, True, True], 0.972),
    ([True, True, False], 0.517),
    ([True, False, True], 0.617),
    ([False], 0.127),
    ([False, False, False], 0.115),
])
def test_valeurs_de_controle(suite, attendue):
    assert suivre(suite) == pytest.approx(attendue, abs=5e-4)


def test_tu01_monte_et_baisse_dans_toute_suite_de_dix_reponses():
    for n in range(1024):
        m = P_INITIALE
        for i in range(10):
            reussite = bool(n >> i & 1)
            suivante = actualiser(m, reussite)
            assert suivante > m if reussite else suivante < m
            assert 0 < suivante < 1
            m = suivante


def test_sous_le_point_fixe_bas_un_echec_ferait_monter_la_maitrise():
    assert POINT_FIXE_BAS == pytest.approx(4 / 35, abs=1e-6)
    assert actualiser(0.05, False) > 0.05
    assert actualiser(POINT_FIXE_BAS + 0.001, False) < POINT_FIXE_BAS + 0.001


def test_fixe_les_paliers():
    mesures = [(0.2, 0), (0.49, 1), (0.5, 1), (0.97, 2), (0.95, 3)]
    assert [palier(*m) for m in mesures] == ["non_evalue", "a_travailler", "en_cours", "en_cours", "acquis"]


def test_mesure_par_competence_et_par_pathologie():
    observations = [
        {"competence": "conduite", "pathologie": "PA", "reussite": True},
        {"competence": "conduite", "pathologie": "PB", "reussite": False},
        {"competence": "raisonnement", "pathologie": "PA", "reussite": False},
    ]
    assert mesurer(observations, "conduite")["observations"] == 2
    assert mesurer(observations, "conduite", "PA")["maitrise"] > P_INITIALE
    assert mesurer(observations, "conduite", "PB")["palier"] == "a_travailler"
    assert mesurer(observations, "interrogatoire") == {
        "maitrise": P_INITIALE, "palier": "non_evalue", "observations": 0,
    }
