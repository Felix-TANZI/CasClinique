"""Module tuteur : choix du cas suivant, aides progressives et explication du bilan."""

from ..texte import cle, normaliser
from .apprenant import SEUIL_ACQUIS, competence_la_plus_faible, mesurer
from .expert import est_jouable, meme_nom

CAS_RECENTS_EXCLUS = 2
TYPES_AIDE = ("orientation", "focalisation", "interpretation", "explication")
_ERREURS_AVANT_SUGGESTION = 2

_NOMS = {
    "interrogatoire": "l'interrogatoire",
    "examen_physique": "l'examen physique",
    "choix_examens": "le choix des examens",
    "raisonnement": "le raisonnement diagnostique",
    "conduite": "la conduite à tenir",
}


# --- Choix du cas ----------------------------------------------------------


def difficulte_visee(maitrise: float) -> int:
    if maitrise < 0.5:
        return 1
    return 2 if maitrise < SEUIL_ACQUIS else 3


def _richesse(contenu: dict, competence: str) -> int:
    """Matière offerte par le cas pour une compétence, à égalité par ailleurs."""
    return len({
        "interrogatoire": contenu["symptomes"],
        "examen_physique": contenu["examen_physique"],
        "choix_examens": contenu["examens_complementaires"],
        "raisonnement": contenu["solution"]["differentiels"],
        "conduite": contenu["solution"]["conduite_a_tenir"],
    }[competence])


def choisir_cas(cas: list[dict], observations: list[dict], cas_vus: list[str]) -> dict | None:
    """Rend {cas, competence, raison}, ou None. `cas_vus` : identifiants, du plus récent au plus ancien.

    Seuls les cas validés et jouables jusqu'au bout sont proposés. Ordre de choix : difficulté la plus
    proche du niveau, puis maîtrise la plus basse de la compétence ciblée sur la pathologie du cas,
    puis richesse du cas pour cette compétence.
    """
    valides = [c for c in cas if c["statut"] == "valide" and not est_jouable(c["contenu"])]
    if not valides:
        return None
    exclusions = (cas_vus[:CAS_RECENTS_EXCLUS], cas_vus[:1], [])
    candidats = next(filter(None, ([c for c in valides if c["id"] not in vus] for vus in exclusions)))

    competence = competence_la_plus_faible(observations)
    mesure = mesurer(observations, competence)
    visee = difficulte_visee(mesure["maitrise"])
    choisi = min(candidats, key=lambda c: (
        abs(c["difficulte"] - visee),
        mesurer(observations, competence, c["pathologie"])["maitrise"],
        -_richesse(c["contenu"], competence),
        normaliser(c["code"]),
        c["code"],
    ))
    debut = f"Ce cas de difficulté {choisi['difficulte']}"
    raison = (
        f"{debut} permet d'évaluer {_NOMS[competence]}, sans mesure à ce jour." if mesure["observations"] == 0
        else f"{debut} fait travailler {_NOMS[competence]}, votre point le moins solide pour l'instant."
    )
    return {"cas": choisi, "competence": competence, "raison": raison}


# --- Aides -----------------------------------------------------------------


def aide_suivante(aides_donnees: int, aides: list[str]) -> dict | None:
    """Une aide de plus en plus précise à chaque demande ; None quand les quatre sont données."""
    if aides_donnees >= min(len(TYPES_AIDE), len(aides)):
        return None
    return {"niveau": aides_donnees + 1, "type": TYPES_AIDE[aides_donnees], "texte": aides[aides_donnees]}


def aide_suggeree(aides_donnees: int, erreurs_depuis_aide: int) -> bool:
    return aides_donnees < len(TYPES_AIDE) and erreurs_depuis_aide >= _ERREURS_AVANT_SUGGESTION


# --- Feedback --------------------------------------------------------------


def _arguments(sens: str, evaluation: dict) -> str:
    indices = " ; ".join(a["indice"] for a in evaluation[sens])
    return f" {sens.capitalize()} « {evaluation['hypothese']} » : {indices}." if indices else ""


def expliquer(bareme: list[dict], analyse: list[dict], reference: str, reponse: dict) -> list[dict]:
    """Ajoute au commentaire du diagnostic les arguments des règles pondérées. Les points ne changent pas."""
    ajout = "".join(_arguments("pour", a) for a in analyse if cle(a["hypothese"]) == cle(reference))
    proposee = next((a for a in analyse if meme_nom(reponse["diagnostic"], a["hypothese"])), None)
    if proposee and cle(proposee["hypothese"]) != cle(reference):
        ajout += _arguments("contre", proposee)
    return [{**b, "commentaire": b["commentaire"] + ajout} if b["critere"] == "diagnostic" else b for b in bareme]
