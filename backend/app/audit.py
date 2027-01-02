from sqlalchemy.orm import Session

from . import horloge
from .modeles import Compte, EvenementAudit


def journaliser(bdd: Session, acteur: Compte | None, action: str, cible: str, resultat: str = "succes", *,
                agent: bool = False) -> None:
    """`cible` : code de cas, identifiant de compte ou format, jamais une donnée de patient.

    Ne valide pas la transaction : l'événement est enregistré avec l'action qu'il décrit.
    Pour tracer un refus, appeler bdd.commit() avant de lever l'erreur.
    """
    nom = "agent" if agent else (acteur.identifiant if acteur else "inconnu")
    role = "agent" if agent else (acteur.role if acteur else "apprenant")
    bdd.add(EvenementAudit(date=horloge.maintenant(), acteur=nom, role=role, action=action, cible=cible,
                           resultat=resultat))
