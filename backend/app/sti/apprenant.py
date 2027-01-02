"""Module apprenant : maîtrise estimée par suivi bayésien des connaissances (BKT).

Une observation est un dictionnaire {competence, pathologie, reussite}, dans l'ordre chronologique.
"""

from collections.abc import Iterable
from functools import reduce

from ..dossier import rubriques_interrogeables

COMPETENCES = ("interrogatoire", "examen_physique", "choix_examens", "raisonnement", "conduite")

P_ERREUR = 0.1  # Se tromper en sachant.
P_HASARD = 0.2  # Réussir sans savoir.
P_APPRENTISSAGE = 0.1  # Apprendre à chaque occasion.
P_INITIALE = 0.2
SEUIL_ACQUIS = 0.95
OBSERVATIONS_ACQUIS = 3
_SEUIL_REUSSITE = 0.7
_SEUIL_EXPLORATION = 0.6


def _borner(valeur: float) -> float:
    return min(1.0, max(0.0, valeur))


def actualiser(maitrise: float, reussite: bool) -> float:
    avant = _borner(maitrise)
    sachant = avant * (1 - P_ERREUR if reussite else P_ERREUR)
    ignorant = (1 - avant) * (P_HASARD if reussite else 1 - P_HASARD)
    apres = sachant / (sachant + ignorant)
    return _borner(apres + (1 - apres) * P_APPRENTISSAGE)


def suivre(reussites: Iterable[bool]) -> float:
    return reduce(actualiser, reussites, P_INITIALE)


# Point fixe bas après un échec (environ 0,114). Au-dessous, l'apprentissage dépasse la baisse due à
# l'échec ; une trace partie de 0,20 reste toujours au-dessus.
POINT_FIXE_BAS = suivre([False] * 200)


def palier(maitrise: float, observations: int) -> str:
    if observations == 0:
        return "non_evalue"
    if maitrise < 0.5:
        return "a_travailler"
    return "acquis" if maitrise >= SEUIL_ACQUIS and observations >= OBSERVATIONS_ACQUIS else "en_cours"


def mesurer(observations: list[dict], competence: str, pathologie: str | None = None) -> dict:
    """Mesure d'une compétence, sur toutes les pathologies ou sur une seule."""
    retenues = [o["reussite"] for o in observations
                if o["competence"] == competence and pathologie in (None, o["pathologie"])]
    maitrise = suivre(retenues)
    return {"maitrise": maitrise, "palier": palier(maitrise, len(retenues)), "observations": len(retenues)}


def competence_la_plus_faible(observations: list[dict]) -> str:
    return min(COMPETENCES, key=lambda c: mesurer(observations, c)["maitrise"])


def observer(seance: dict, bareme: list[dict]) -> list[dict]:
    """Réussite ou échec par compétence. Sans matière dans le cas, une compétence n'est pas observée."""
    points = {b["critere"]: b["points"] for b in bareme}
    reussites = {}
    attendues = rubriques_interrogeables(seance["cas"]["contenu"])
    if attendues:
        vues = {d["rubrique"] for d in seance["decouvertes"] if d["disponible"]}
        reussites["interrogatoire"] = len(vues.intersection(attendues)) / len(attendues) >= _SEUIL_EXPLORATION
    physiques = seance["examens_physiques"]
    if physiques:
        reussites["examen_physique"] = sum(e["demande"] for e in physiques) / len(physiques) >= _SEUIL_EXPLORATION
    reponse_donnee = any(a["niveau"] == 4 for a in seance["aides"])
    reussites["choix_examens"] = points["examens"] >= 20 * _SEUIL_REUSSITE
    reussites["raisonnement"] = (
        not reponse_donnee and points["diagnostic"] + points["differentiels"] >= 60 * _SEUIL_REUSSITE
    )
    reussites["conduite"] = points["conduite"] >= 20 * _SEUIL_REUSSITE
    return [{"competence": c, "reussite": r} for c, r in reussites.items()]
