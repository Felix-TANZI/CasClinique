"""Accès à COMPUCLINIC. Pour brancher la vraie base : écrire ici une autre classe ayant la forme de `Source`,
et la rendre depuis `ouvrir`. Le reste de l'agent ne connaît que `Source` et `Consultation`."""

import json
import sqlite3
from collections.abc import Iterator
from contextlib import closing
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Protocol


@dataclass(frozen=True)
class Identite:
    """Ce qui identifie la personne. Sert seulement à masquer : rien de ceci n'est envoyé."""

    noms: tuple[str, ...] = ()  # Patient, proches et soignants
    lieux: tuple[str, ...] = ()
    telephones: tuple[str, ...] = ()
    emails: tuple[str, ...] = ()
    numeros: tuple[str, ...] = ()  # Dossier, assurance, identifiant de consultation
    date_naissance: date | None = None


@dataclass(frozen=True)
class Consultation:
    identifiant: str
    specialite: str
    date: date
    identite: Identite
    rubriques: dict = field(default_factory=dict)  # Valeurs brutes ; None = non renseigné


class Source(Protocol):
    fictive: bool

    def consultations(self) -> Iterator[Consultation | None]:
        """None : une ligne illisible, à compter comme une erreur."""

    def traiter_retour(self, retour: dict) -> str:
        """Enregistre une incohérence (sans effet si elle est déjà connue) et rend la réponse à transmettre."""


class SourceFictive:
    fictive = True
    _REPONSE = "Réponse fictive : signalement enregistré dans la fausse base COMPUCLINIC. Aucun dossier réel concerné."
    _JSON = ("symptomes", "antecedents_medicaux", "traitements_en_cours", "mode_de_vie", "constantes",
             "examen_physique", "examens_complementaires")
    _PERSONNELLES = ("sexe", "etat_civil", "profession", "nombre_enfants", "groupe_sanguin")

    def __init__(self, chemin: Path):
        if not chemin.is_file():
            raise FileNotFoundError(f"Base introuvable : {chemin}. Créez-la : python -m agent.fausse_base {chemin}")
        self._uri = chemin.resolve().as_uri()

    def _connexion(self, mode: str) -> sqlite3.Connection:
        return sqlite3.connect(f"{self._uri}?mode={mode}", uri=True)

    def consultations(self) -> Iterator[Consultation | None]:
        with closing(self._connexion("ro")) as base:
            base.row_factory = sqlite3.Row
            requete = ("SELECT c.*, p.* FROM consultations c JOIN patients p ON p.id = c.patient_id "
                       "ORDER BY c.date, c.id")
            for ligne in base.execute(requete):
                try:
                    yield self._lire(ligne)
                except (ValueError, TypeError):
                    yield None

    def _lire(self, ligne: sqlite3.Row) -> Consultation:
        def presents(*colonnes: str) -> tuple[str, ...]:
            return tuple(ligne[c] for c in colonnes if ligne[c])

        rubriques = {c: json.loads(ligne[c]) if ligne[c] else None for c in self._JSON}
        rubriques |= {c: ligne[c] for c in ("motif", "antecedents_familiaux")}
        rubriques["donnees_personnelles"] = {c: ligne[c] for c in self._PERSONNELLES}
        naissance = ligne["date_naissance"]
        return Consultation(
            identifiant=ligne["id"], specialite=ligne["specialite"] or "", date=date.fromisoformat(ligne["date"]),
            identite=Identite(
                noms=presents("nom", "prenom", "personne_contact", "medecin"), lieux=presents("adresse", "ville"),
                telephones=presents("telephone"), emails=presents("email"),
                numeros=presents("numero_dossier", "numero_assurance", "id"),
                date_naissance=date.fromisoformat(naissance) if naissance else None,
            ),
            rubriques=rubriques,
        )

    def traiter_retour(self, retour: dict) -> str:
        valeurs = [retour.get(c) for c in ("id", "empreinte", "cas_code", "champ", "description")]
        with closing(self._connexion("rw")) as base, base:
            base.execute("INSERT OR IGNORE INTO retours_casclinique VALUES (?,?,?,?,?,?,?)",
                         (*valeurs, datetime.now(UTC).isoformat(timespec="seconds"), self._REPONSE))
        return self._REPONSE


def ouvrir(chemin: Path) -> Source:
    return SourceFictive(chemin)
