"""Identifiants neutres et ordre stable, propres à chaque séance."""

import hashlib
from collections.abc import Callable
from typing import TypeVar

T = TypeVar("T")


def _empreinte(graine: str, valeur: str) -> str:
    return hashlib.sha256(f"{graine}|{valeur}".encode()).hexdigest()


def identifiant_neutre(graine: str, prefixe: str, valeur: str) -> str:
    """Identifiant sans signification : il ne dit pas de quel élément du cas il vient."""
    return f"{prefixe}-{_empreinte(graine, valeur)[:12]}"


def melanger(graine: str, elements: list[T], texte_de: Callable[[T], str], est_bonne: Callable[[T], bool]) -> list[T]:
    """Même ordre pour une même graine.

    Si le hasard regroupe toutes les bonnes réponses en tête, la première est échangée avec la dernière.
    """
    ordre = sorted(elements, key=lambda e: _empreinte(graine, texte_de(e)))
    bonnes = sum(map(est_bonne, ordre))
    if 0 < bonnes < len(ordre) and all(map(est_bonne, ordre[:bonnes])):
        ordre[0], ordre[-1] = ordre[-1], ordre[0]
    return ordre
