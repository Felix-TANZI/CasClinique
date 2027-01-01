"""Comparaison de textes. Transposition fidèle de frontend/src/serveur/simulation/moteur/texte.ts."""

import re
import unicodedata
from collections.abc import Iterable

NON_DISPONIBLE = "Non disponible"
_MOTS_VIDES = set(
    "a au aux avec ce ces chez d dans de des du elle en est et il je l la le les leur ma mes mon ou par pas plus "
    "pour qu que qui sa ses son sur un une vos votre vous y".split()
)


def normaliser(texte: str) -> str:
    """Minuscules, sans accent ni ponctuation, espaces réduits."""
    t = texte.lower().replace("œ", "oe").replace("æ", "ae")
    t = "".join(c for c in unicodedata.normalize("NFD", t) if not unicodedata.category(c).startswith("M"))
    return re.sub(r"[^a-z0-9]+", " ", t).strip()


def mots_utiles(texte: str) -> list[str]:
    return [m for m in normaliser(texte).split(" ") if m and m not in _MOTS_VIDES]


def cle(texte: str) -> str:
    """Clé de comparaison : indifférente aux articles et aux prépositions."""
    return " ".join(mots_utiles(texte)) or normaliser(texte)


def racines(texte: str) -> set[str]:
    return {re.sub(r"s$", "", m[:6]) for m in mots_utiles(texte) if len(m) >= 4}


def mots_communs(question: str, nom: str) -> int:
    return len(racines(nom) & racines(question))


def uniques(valeurs: Iterable[str]) -> list[str]:
    vues: set[str] = set()
    sortie = []
    for v in valeurs:
        k = cle(v)
        if k and k not in vues:
            vues.add(k)
            sortie.append(v)
    return sortie
