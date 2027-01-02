"""Export CSV des cas. Transposition de frontend/src/serveur/simulation/moteur/export.ts."""

import re
from collections.abc import Callable, Iterable

from .horloge import iso
from .schemas import CasDetail
from .texte import NON_DISPONIBLE

_SEPARATEUR = ";"  # Attendu par les tableurs réglés en français.
_FORMULE = re.compile(r"[\s\ufeff]*[=+\-@＝＋－＠]|[\t\r\n]")


def cellule_csv(valeur: str | int | None) -> str:
    """Neutralise les formules de tableur, y compris leurs variantes pleine chasse."""
    texte = "" if valeur is None else str(valeur)
    sure = f"'{texte}" if _FORMULE.match(texte) else texte
    return '"' + sure.replace('"', '""') + '"'


def _liste(elements: Iterable[str]) -> str:
    return " | ".join(elements)


def _resultat(valeur: str | None) -> str:
    return NON_DISPONIBLE if valeur is None else valeur


_COLONNES: dict[str, Callable[[CasDetail], str | int | None]] = {
    "code": lambda c: c.code,
    "fictif": lambda c: "oui" if c.fictif else "non",
    "statut": lambda c: c.statut,
    "specialite": lambda c: c.specialite_id,
    "pathologie": lambda c: c.pathologie,
    "difficulte": lambda c: c.difficulte,
    "version": lambda c: c.version,
    "modifie_le": lambda c: iso(c.modifie_le),
    "motif": lambda c: c.contenu.motif,
    "age": lambda c: c.contenu.donnees_personnelles.age,
    "sexe": lambda c: c.contenu.donnees_personnelles.sexe,
    "symptomes": lambda c: _liste(s.nom for s in c.contenu.symptomes),
    "constantes": lambda c: _liste(f"{k.nom} : {k.valeur} {k.unite or ''}".strip() for k in c.contenu.constantes),
    "examen_physique": lambda c: _liste(f"{e.nom} : {_resultat(e.resultat)}" for e in c.contenu.examen_physique),
    "examens": lambda c: _liste(
        f"{e.nom} [{e.pertinence}] : {_resultat(e.resultat)}" for e in c.contenu.examens_complementaires
    ),
    "diagnostic": lambda c: c.contenu.solution.diagnostic,
    "differentiels": lambda c: _liste(c.contenu.solution.differentiels),
    "conduite_a_tenir": lambda c: _liste(c.contenu.solution.conduite_a_tenir),
    "explication": lambda c: c.contenu.solution.explication,
    "sources": lambda c: _liste(f"{s.titre} ({s.organisme}, {s.annee}) {s.lien}" for s in c.contenu.solution.sources),
    "rubriques_manquantes": lambda c: _liste(c.rubriques_manquantes),
}


def vers_csv(cas: Iterable[CasDetail]) -> str:
    lignes = [list(_COLONNES), *([lire(c) for lire in _COLONNES.values()] for c in cas)]
    return "\ufeff" + "".join(_SEPARATEUR.join(map(cellule_csv, ligne)) + "\r\n" for ligne in lignes)
