"""Rubriques d'un cas : lesquelles manquent, lesquelles relèvent de l'interrogatoire."""

_RUBRIQUES = {  # rubrique -> clé dans ContenuCas
    "donnees_personnelles": "donnees_personnelles",
    "motif": "motif",
    "symptomes": "symptomes",
    "antecedents_familiaux": "antecedents_familiaux",
    "antecedents_medicaux": "antecedents_medicaux",
    "traitement_en_cours": "traitements_en_cours",
    "mode_de_vie": "mode_de_vie",
    "constantes": "constantes",
    "examen_physique": "examen_physique",
    "examens_complementaires": "examens_complementaires",
}
CLES_RUBRIQUES = dict(_RUBRIQUES)
_INTERROGATOIRE = (
    "donnees_personnelles", "symptomes", "antecedents_familiaux", "antecedents_medicaux", "traitement_en_cours",
    "mode_de_vie",
)


def est_vide(valeur) -> bool:
    if valeur is None:
        return True
    if isinstance(valeur, str):
        return not valeur.strip()
    if isinstance(valeur, list):
        return len(valeur) == 0
    if isinstance(valeur, dict):
        return all(est_vide(v) for v in valeur.values())
    return False


def rubriques_manquantes(contenu: dict) -> list[str]:
    return [r for r, c in _RUBRIQUES.items() if est_vide(contenu.get(c))]


def rubriques_interrogeables(contenu: dict) -> list[str]:
    manquantes = rubriques_manquantes(contenu)
    return [r for r in _INTERROGATOIRE if r not in manquantes]
