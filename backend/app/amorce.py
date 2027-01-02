"""Initialise la base : python -m app.amorce. Sans effet sur ce qui existe déjà."""

import json
from datetime import datetime
from pathlib import Path

from sqlalchemy.orm import Session

from .bdd import Base, moteur
from .config import reglages
from .modeles import Cas, Compte, Specialite, VersionCas
from .securite import hacher

FICHIER = Path(__file__).parent.parent / "donnees" / "cas_initiaux.json"
COMPTES_DEMO = [
    ("apprenant1", "Apprenant 1", "apprenant", None),
    ("apprenant2", "Apprenant 2", "apprenant", None),
    ("expert.infectio", "Expert infectiologie", "expert", "infectiologie"),
    ("expert.cardio", "Expert cardiologie", "expert", "cardiologie"),
    ("admin", "Administrateur", "administrateur", None),
]
_CHAMPS = (
    "id code fictif statut specialite_id pathologie difficulte motif version contenu provenance champs_suspects "
    "rubriques_manquantes conduites_leurres synonymes_diagnostic"
).split()


def _date(texte: str) -> datetime:
    return datetime.fromisoformat(texte.replace("Z", "+00:00"))


def ajouter_cas(bdd: Session, donnees: dict) -> Cas:
    """`donnees` : un cas complet au format de donnees/cas_initiaux.json."""
    cas = Cas(**{c: donnees[c] for c in _CHAMPS}, modifie_le=_date(donnees["modifie_le"]))
    bdd.add(cas)
    bdd.flush()
    for h in donnees["historique"]:
        contenu = donnees["contenu"] if h["version"] == donnees["version"] else None
        bdd.add(VersionCas(cas_id=cas.id, **{**h, "date": _date(h["date"])}, contenu=contenu))
    return cas


def amorcer(bdd: Session, mot_de_passe: str) -> None:
    if len(mot_de_passe) < 12:
        raise SystemExit("MOT_DE_PASSE_DEMO doit compter 12 caractères au minimum.")
    donnees = json.loads(FICHIER.read_text(encoding="utf-8"))
    for s in donnees["specialites"]:
        if not bdd.get(Specialite, s["id"]):
            bdd.add(Specialite(**s))
    bdd.flush()
    for c in donnees["cas"]:
        if not bdd.get(Cas, c["id"]):
            ajouter_cas(bdd, c)
    existants = {c.identifiant_cle for c in bdd.query(Compte)}
    for identifiant, nom, role, specialite in COMPTES_DEMO:
        if identifiant not in existants:
            bdd.add(Compte(identifiant=identifiant, identifiant_cle=identifiant, nom_affiche=nom, role=role,
                           specialite_id=specialite, empreinte=hacher(mot_de_passe)))
    bdd.commit()


if __name__ == "__main__":
    Base.metadata.create_all(moteur())
    with Session(moteur()) as session:
        amorcer(session, reglages().mot_de_passe_demo)
    print("Base initialisée.")
