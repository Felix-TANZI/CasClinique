"""Vie d'une extraction et entrée des cas envoyés par l'agent. Rien de ce que dit l'agent n'est cru sur parole."""

import re
from datetime import timedelta
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import false, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import horloge
from .audit import journaliser
from .dossier import CLES_RUBRIQUES, rubriques_manquantes
from .erreurs import ErreurMetier, conflit, introuvable
from .modeles import Cas, Compte, Extraction, MessageAgent, Specialite, VersionCas, nouvel_id
from .schemas import ContenuCas, Difficulte, ErreurExtraction
from .texte import normaliser

DELAI_AGENT = timedelta(minutes=5)
AUTEUR_AGENT = "Agent d'extraction"
_MESSAGES = {
    "specialite_inconnue": "Une consultation relève d'une spécialité non déclarée.",
    "cas_invalide": "Un cas reçu ne respecte pas le format attendu : il a été refusé.",
    "identifiant_detecte": "Un cas reçu contenait encore un téléphone ou un e-mail : il a été refusé.",
    "consultation_non_preparee": "Une consultation illisible ou mal anonymisée est restée chez COMPUCLINIC.",
    "base_illisible": "L'agent n'a pas pu lire la base de COMPUCLINIC.",
    "agent_injoignable": "L'agent de COMPUCLINIC n'a pas terminé dans le délai. Vérifiez qu'il est lancé.",
}


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class SuspectRecu(_Strict):
    champ: Annotated[str, Field(min_length=1, max_length=200)]
    extrait: Annotated[str, Field(max_length=300)]
    raison: Annotated[str, Field(min_length=1, max_length=500)]


class CasRecu(_Strict):
    empreinte: Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{64}$")]
    specialite: Annotated[str, Field(max_length=60)]
    pathologie: Annotated[str, Field(min_length=1, max_length=120)]
    difficulte: Difficulte
    contenu: dict  # Contrôlé par contenu_strict
    champs_suspects: Annotated[list[SuspectRecu], Field(max_length=200)]


class Lot(_Strict):
    extraction_id: Annotated[str, Field(max_length=80)]
    lot: Annotated[int, Field(ge=0, le=1_000_000)]
    source_fictive: bool
    cas: Annotated[list[dict], Field(min_length=1, max_length=50)]


class FinExtraction(_Strict):
    consultations_lues: Annotated[int, Field(ge=0, le=1_000_000)]
    # Des codes seulement : un texte libre pourrait contenir une donnée de patient.
    erreurs: Annotated[list[Literal["consultation_non_preparee", "base_illisible"]], Field(max_length=1000)]


class BilanLot(BaseModel):
    crees: int = 0
    doublons: int = 0
    refuses: int = 0


# --- Contrôles --------------------------------------------------------------------------------------------------------

# Second contrôle, volontairement indépendant de celui de l'agent : une erreur là-bas ne se répète pas ici.
_IDENTIFIANTS = re.compile(
    r"[^\s@]+@[^\s@]+"
    r"|(?:\+|\b00)\s?\d(?:[\s.\-()]{0,3}\d){7,13}"
    r"|(?<![\d.,/])(?:6[25-9]|2[2-4])\d?(?:[\s.\-]{0,3}\d){6,7}(?![\d/]|,\d)"
    r"|(?<![\d.,/])6(?:[\s.\-/]\d{2}){4}(?!\d)"
)


def contient_identifiant(valeur) -> bool:
    if isinstance(valeur, str):
        return _IDENTIFIANTS.search(valeur) is not None
    if isinstance(valeur, dict):
        return any(contient_identifiant(v) for v in (*valeur, *valeur.values()))
    return isinstance(valeur, list) and any(contient_identifiant(v) for v in valeur)


def contenu_strict(brut: dict) -> dict:
    """ContenuCas ignore les champs inconnus ; ici, toute différence avec le format est un refus."""
    contenu = ContenuCas.model_validate(brut).model_dump()
    if contenu != brut:
        raise ValueError("champ inconnu ou valeur mal formée")
    return contenu


# --- Extractions ------------------------------------------------------------------------------------------------------


def _verrouiller(bdd: Session) -> None:
    """Une seule opération d'extraction à la fois, jusqu'à la fin de la transaction."""
    if bdd.get_bind().dialect.name == "postgresql":
        bdd.execute(text("SELECT pg_advisory_xact_lock(815001)"))
    else:  # SQLite : une écriture, même sans effet, réserve la base.
        bdd.execute(update(Extraction).where(false()).values(statut="en_cours"))


def _erreur(code: str) -> dict:
    return ErreurExtraction(code=code, message=_MESSAGES[code]).model_dump()


def expirer_extractions(bdd: Session) -> None:
    """Agent éteint ou coupé : l'extraction échoue au lieu de bloquer l'administrateur. Valide si besoin."""
    limite = horloge.maintenant() - DELAI_AGENT
    en_cours = select(Extraction).where(Extraction.statut == "en_cours")
    if not any((e.prise_le or e.lancee_le) <= limite for e in bdd.scalars(en_cours)):
        return
    _verrouiller(bdd)
    for e in bdd.scalars(en_cours.execution_options(populate_existing=True)):
        if (e.prise_le or e.lancee_le) <= limite:
            e.statut, e.terminee_le = "echouee", horloge.maintenant()
            e.erreurs = [*e.erreurs, _erreur("agent_injoignable")]
            journaliser(bdd, None, "extraction", "agent injoignable", "echec", agent=True)
    bdd.commit()


def lancer_extraction(bdd: Session, compte: Compte) -> Extraction:
    expirer_extractions(bdd)
    _verrouiller(bdd)
    if bdd.scalar(select(Extraction.id).where(Extraction.statut == "en_cours").limit(1)):
        raise conflit("extraction_en_cours", "Une extraction est déjà en cours. Attendez sa fin.")
    extraction = Extraction(id=nouvel_id(), statut="en_cours", lancee_le=horloge.maintenant(),
                            auteur=compte.nom_affiche, consultations_lues=0,
                            cas_crees=0, doublons_ignores=0, champs_suspects=0, erreurs=[])
    bdd.add(extraction)
    journaliser(bdd, compte, "extraction", "lancement")
    bdd.commit()
    return extraction


def prendre_ordre(bdd: Session) -> Extraction | None:
    """Rendue tant qu'elle n'est pas finie : si la réponse se perd, l'agent la redemande."""
    expirer_extractions(bdd)
    extraction = bdd.scalar(select(Extraction).where(Extraction.statut == "en_cours").order_by(Extraction.lancee_le))
    if extraction and not extraction.prise_le:
        extraction.prise_le = horloge.maintenant()
        journaliser(bdd, None, "extraction", "ordre reçu", agent=True)
        bdd.commit()
    return extraction


def _extraction(bdd: Session, identifiant: str) -> Extraction:
    extraction = bdd.get(Extraction, identifiant, populate_existing=True)
    if not extraction:
        raise introuvable("Extraction")
    return extraction


def terminer_extraction(bdd: Session, identifiant: str, fin: FinExtraction) -> Extraction:
    """Sans effet si l'extraction est déjà terminée : l'agent peut répéter sa demande."""
    expirer_extractions(bdd)
    _verrouiller(bdd)
    e = _extraction(bdd, identifiant)
    if e.statut == "en_cours":
        e.consultations_lues, e.terminee_le = fin.consultations_lues, horloge.maintenant()
        e.erreurs = [*e.erreurs, *map(_erreur, fin.erreurs)]
        e.statut = "reussie" if not e.erreurs else "partielle" if len(e.erreurs) < e.consultations_lues else "echouee"
        journaliser(bdd, None, "extraction", f"{e.cas_crees} cas créés", "echec" if e.statut == "echouee" else "succes",
                    agent=True)
    bdd.commit()
    return e


# --- Entrée des cas ---------------------------------------------------------------------------------------------------


def _prochain_code(bdd: Session) -> str:
    codes = bdd.scalars(select(Cas.code).where(Cas.code.like("EXT-%")))
    numeros = [int(m[1]) for c in codes if (m := re.fullmatch(r"EXT-(\d+)", c))]
    return f"EXT-{max(numeros, default=0) + 1:03d}"


def _creer_cas(bdd: Session, recu: CasRecu, contenu: dict, specialite: Specialite, fictif: bool) -> Cas:
    manquantes, instant, identifiant = rubriques_manquantes(contenu), horloge.maintenant(), nouvel_id()
    cas = Cas(
        id=identifiant, code=_prochain_code(bdd), fictif=fictif, statut="a_verifier", specialite_id=specialite.id,
        pathologie=recu.pathologie, difficulte=recu.difficulte, motif=contenu["motif"], version=1, modifie_le=instant,
        contenu=contenu, rubriques_manquantes=manquantes, conduites_leurres=[], synonymes_diagnostic=[],
        provenance=[{"champ": champ, "statut": "absent" if rubrique in manquantes else "present", "auteur": None,
                     "source": None} for rubrique, champ in CLES_RUBRIQUES.items()],
        champs_suspects=[{"id": f"{identifiant}-suspect-{n}", **s.model_dump(), "traite": False}
                         for n, s in enumerate(recu.champs_suspects, 1)],
        empreinte_consultation=recu.empreinte,
    )
    bdd.add(cas)
    bdd.flush()
    commentaire = "Difficulté et pathologie provisoires, à fixer par l'expert."
    if fictif:
        commentaire = f"Donnée fictive, extraite de la fausse base COMPUCLINIC. {commentaire}"
    bdd.add(VersionCas(cas_id=identifiant, version=1, date=instant, auteur=AUTEUR_AGENT, action="creation",
                       commentaire=commentaire, contenu=contenu))
    return cas


def _integrer(bdd: Session, lot: Lot) -> BilanLot:
    _verrouiller(bdd)
    extraction = _extraction(bdd, lot.extraction_id)
    if extraction.statut != "en_cours":
        raise conflit("extraction_terminee", "Cette extraction est terminée : elle n'accepte plus de cas.")
    marque = f"lot:{extraction.id}:{lot.lot}"
    if bdd.get(MessageAgent, marque):
        return BilanLot()  # Lot déjà compté : la réponse précédente s'était perdue.
    bdd.add(MessageAgent(numero=marque, recu_le=horloge.maintenant()))

    specialites = {normaliser(s.nom): s for s in bdd.scalars(select(Specialite).where(Specialite.active))}
    bilan, erreurs, suspects = BilanLot(), [], 0
    for brut in lot.cas:
        try:
            recu = CasRecu.model_validate(brut)
            contenu = contenu_strict(recu.contenu)
        except ValueError:  # ValidationError en est une.
            erreurs.append("cas_invalide")
            continue
        if contient_identifiant({**brut, "empreinte": ""}):
            erreurs.append("identifiant_detecte")
        elif bdd.scalar(select(Cas.id).where(Cas.empreinte_consultation == recu.empreinte)):
            bilan.doublons += 1
        elif not (specialite := specialites.get(normaliser(recu.specialite))):
            erreurs.append("specialite_inconnue")
        else:
            cas = _creer_cas(bdd, recu, contenu, specialite, lot.source_fictive)
            bilan.crees += 1
            suspects += len(cas.champs_suspects)
    bilan.refuses = len(erreurs)
    extraction.cas_crees += bilan.crees
    extraction.doublons_ignores += bilan.doublons
    extraction.champs_suspects += suspects
    extraction.erreurs = [*extraction.erreurs, *map(_erreur, erreurs)]
    if refuses := len([e for e in erreurs if e != "specialite_inconnue"]):
        journaliser(bdd, None, "extraction", f"{refuses} cas refusés", "refus", agent=True)
    bdd.commit()
    return bilan


def integrer(bdd: Session, lot: Lot) -> BilanLot:
    """Tout le lot ou rien. Si un code ou une empreinte vient d'être pris ailleurs, on recommence sur l'état à jour."""
    expirer_extractions(bdd)
    for _ in range(3):
        try:
            return _integrer(bdd, lot)
        except IntegrityError:
            bdd.rollback()
    raise ErreurMetier(503, "occupe", "Le service est occupé. Réessayez.")


