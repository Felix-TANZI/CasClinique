"""Tables. Les colonnes Json ne détectent pas les changements internes : réaffecter la valeur entière."""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, ForeignKey, Index, Integer, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from . import horloge
from .bdd import Base, Instant, Json


def nouvel_id() -> str:
    return str(uuid.uuid4())


def _cle():
    return mapped_column(String(80), primary_key=True, default=nouvel_id)


class Specialite(Base):
    __tablename__ = "specialites"
    id: Mapped[str] = _cle()
    nom: Mapped[str] = mapped_column(String(60))
    pathologies: Mapped[list] = mapped_column(Json, default=list)
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class Compte(Base):
    __tablename__ = "comptes"
    id: Mapped[str] = _cle()
    identifiant: Mapped[str] = mapped_column(String(80))
    identifiant_cle: Mapped[str] = mapped_column(String(80), unique=True)  # Minuscules : unicité sans casse.
    nom_affiche: Mapped[str] = mapped_column(String(80))
    role: Mapped[str] = mapped_column(String(20))
    specialite_id: Mapped[str | None] = mapped_column(ForeignKey("specialites.id"))
    actif: Mapped[bool] = mapped_column(Boolean, default=True)
    derniere_connexion: Mapped[datetime | None] = mapped_column(Instant)
    empreinte: Mapped[str] = mapped_column(Text)  # Argon2id


class Jeton(Base):
    """Un JWT n'est accepté que si son jti figure ici : déconnexion et désactivation immédiates."""

    __tablename__ = "jetons"
    jti: Mapped[str] = mapped_column(String(80), primary_key=True)
    compte_id: Mapped[str] = mapped_column(ForeignKey("comptes.id"), index=True)
    expire_le: Mapped[datetime] = mapped_column(Instant)


class Cas(Base):
    __tablename__ = "cas"
    id: Mapped[str] = _cle()
    code: Mapped[str] = mapped_column(String(20), unique=True)
    fictif: Mapped[bool] = mapped_column(Boolean, default=True)
    statut: Mapped[str] = mapped_column(String(20), index=True)
    specialite_id: Mapped[str] = mapped_column(ForeignKey("specialites.id"), index=True)
    pathologie: Mapped[str] = mapped_column(String(120))
    difficulte: Mapped[int] = mapped_column(Integer)
    motif: Mapped[str] = mapped_column(Text)
    version: Mapped[int] = mapped_column(Integer, default=1)
    modifie_le: Mapped[datetime] = mapped_column(Instant, default=lambda: horloge.maintenant())
    contenu: Mapped[dict] = mapped_column(Json)  # Forme de schemas.ContenuCas
    provenance: Mapped[list] = mapped_column(Json, default=list)
    champs_suspects: Mapped[list] = mapped_column(Json, default=list)
    rubriques_manquantes: Mapped[list] = mapped_column(Json, default=list)
    conduites_leurres: Mapped[list] = mapped_column(Json, default=list)
    synonymes_diagnostic: Mapped[list] = mapped_column(Json, default=list)
    empreinte_consultation: Mapped[str | None] = mapped_column(String(64), unique=True)  # HMAC calculé par l'agent


class VersionCas(Base):
    __tablename__ = "versions_cas"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    cas_id: Mapped[str] = mapped_column(ForeignKey("cas.id"), index=True)
    version: Mapped[int] = mapped_column(Integer)
    date: Mapped[datetime] = mapped_column(Instant)
    auteur: Mapped[str] = mapped_column(String(80))
    action: Mapped[str] = mapped_column(String(20))
    commentaire: Mapped[str | None] = mapped_column(Text)
    contenu: Mapped[dict | None] = mapped_column(Json)  # Copie du contenu à cette version


class Incoherence(Base):
    __tablename__ = "incoherences"
    id: Mapped[str] = _cle()
    cas_id: Mapped[str] = mapped_column(ForeignKey("cas.id"), index=True)
    champ: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text)
    auteur: Mapped[str] = mapped_column(String(80))
    signalee_le: Mapped[datetime] = mapped_column(Instant)
    transmise_le: Mapped[datetime | None] = mapped_column(Instant)
    traitee_le: Mapped[datetime | None] = mapped_column(Instant)
    reponse: Mapped[str | None] = mapped_column(Text)


class Seance(Base):
    __tablename__ = "seances"
    # Une seule séance ouverte par apprenant, garantie par la base même en cas de double clic.
    __table_args__ = (
        Index(
            "une_seance_ouverte",
            "compte_id",
            unique=True,
            sqlite_where=text("statut = 'en_cours'"),
            postgresql_where=text("statut = 'en_cours'"),
        ),
    )
    id: Mapped[str] = _cle()
    compte_id: Mapped[str] = mapped_column(ForeignKey("comptes.id"), index=True)
    cas_id: Mapped[str] = mapped_column(ForeignKey("cas.id"))
    statut: Mapped[str] = mapped_column(String(20), default="en_cours")
    commencee_le: Mapped[datetime] = mapped_column(Instant)
    terminee_le: Mapped[datetime | None] = mapped_column(Instant)
    cas_fige: Mapped[dict] = mapped_column(Json)  # Copie complète du cas : une correction ne change pas la séance.
    etat: Mapped[dict] = mapped_column(Json)  # Découvertes, messages, examens, hypothèses, aides…
    bilan: Mapped[dict | None] = mapped_column(Json)
    revision: Mapped[int] = mapped_column(Integer, nullable=False)
    # Deux écritures simultanées : la seconde lève StaleDataError au lieu d'écraser la première.
    __mapper_args__ = {"version_id_col": revision}


class Observation(Base):
    """Trace du modèle de l'apprenant (BKT), dans l'ordre des id."""

    __tablename__ = "observations"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    compte_id: Mapped[str] = mapped_column(ForeignKey("comptes.id"), index=True)
    seance_id: Mapped[str] = mapped_column(ForeignKey("seances.id"))
    competence: Mapped[str] = mapped_column(String(30))
    pathologie: Mapped[str] = mapped_column(String(120))
    reussite: Mapped[bool] = mapped_column(Boolean)


class Extraction(Base):
    __tablename__ = "extractions"
    __table_args__ = (
        Index(
            "une_extraction_en_cours",
            "statut",
            unique=True,
            sqlite_where=text("statut = 'en_cours'"),
            postgresql_where=text("statut = 'en_cours'"),
        ),
    )
    id: Mapped[str] = _cle()
    statut: Mapped[str] = mapped_column(String(20), default="en_cours")
    lancee_le: Mapped[datetime] = mapped_column(Instant)
    prise_le: Mapped[datetime | None] = mapped_column(Instant)  # Réception de l'ordre par l'agent
    terminee_le: Mapped[datetime | None] = mapped_column(Instant)
    auteur: Mapped[str] = mapped_column(String(80))
    consultations_lues: Mapped[int] = mapped_column(Integer, default=0)
    cas_crees: Mapped[int] = mapped_column(Integer, default=0)
    doublons_ignores: Mapped[int] = mapped_column(Integer, default=0)
    champs_suspects: Mapped[int] = mapped_column(Integer, default=0)
    erreurs: Mapped[list] = mapped_column(Json, default=list)


class MessageAgent(Base):
    """Numéros uniques déjà reçus de l'agent : un message rejoué est refusé."""

    __tablename__ = "messages_agent"
    numero: Mapped[str] = mapped_column(String(80), primary_key=True)
    recu_le: Mapped[datetime] = mapped_column(Instant, index=True)


class EvenementAudit(Base):
    __tablename__ = "audit"
    numero: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    date: Mapped[datetime] = mapped_column(Instant)
    acteur: Mapped[str] = mapped_column(String(80))
    role: Mapped[str] = mapped_column(String(20))
    action: Mapped[str] = mapped_column(String(20), index=True)
    cible: Mapped[str] = mapped_column(String(200))
    resultat: Mapped[str] = mapped_column(String(10))
