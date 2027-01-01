"""Canal réservé à l'agent de COMPUCLINIC : application séparée de l'API publique, lancée par app/lancer_canal.py.

TLS 1.3 avec certificat client (mTLS) garantit qui parle et cache le contenu ; la signature de chaque message garantit
qu'il n'est ni modifié, ni rejoué. HMAC-SHA256 plutôt qu'Ed25519 : les deux extrémités sont déjà authentifiées par
certificat, et un secret partagé se vérifie avec la seule bibliothèque standard.
"""

import hashlib
import hmac
import re
from datetime import timedelta
from functools import lru_cache
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, FastAPI, Request
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from . import erreurs, horloge, ingestion, schemas
from .audit import journaliser
from .erreurs import ErreurMetier, introuvable, refus_metier
from .modeles import Cas, Incoherence, MessageAgent
from .securite import Bdd

TAILLE_MAX = 2 * 1024 * 1024
FENETRE = timedelta(minutes=5)
CONSERVATION = 3 * FENETRE  # Un message reste acceptable 10 min au plus (5 avant, 5 après) : son numéro est gardé 15.
RETOURS_MAX = 50


class ReglagesCanal(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="canal_", env_file=".env", extra="ignore")

    secret: str = Field(min_length=32)
    certificat: Path = Path("certificats/canal.crt")
    cle: Path = Path("certificats/canal.key")
    autorite: Path = Path("certificats/autorite.crt")
    hote: str = "127.0.0.1"
    port: int = 8443


@lru_cache
def reglages_canal() -> ReglagesCanal:
    try:
        return ReglagesCanal()  # type: ignore[call-arg]
    except ValidationError as e:
        # Sans la valeur reçue : elle pourrait être un secret mal recopié.
        noms = ", ".join(f"CANAL_{str(x['loc'][0]).upper()}" for x in e.errors(include_input=False))
        raise RuntimeError(f"Canal mal réglé : {noms} absent ou invalide (secret : 32 caractères).") from None


# --- Signature --------------------------------------------------------------------------------------------------------


def signer(secret: str, methode: str, chemin: str, horodatage: str, numero: str, corps: bytes) -> str:
    """Même calcul que agent/client.py. Aucun champ ne contient de saut de ligne : pas d'ambiguïté."""
    message = "\n".join((methode, chemin, horodatage, numero, hashlib.sha256(corps).hexdigest()))
    return hmac.new(secret.encode(), message.encode(), hashlib.sha256).hexdigest()


async def corps_borne(requete: Request) -> bytes:
    """S'arrête dès le dépassement, même si Content-Length est absent ou faux."""
    corps = bytearray()
    async for morceau in requete.stream():
        corps += morceau
        if len(corps) > TAILLE_MAX:
            raise ErreurMetier(413, "corps_trop_grand", "Message trop volumineux.")
    return bytes(corps)


def message_signe(requete: Request, bdd: Bdd, corps: Annotated[bytes, Depends(corps_borne)],
                  reglages: Annotated[ReglagesCanal, Depends(reglages_canal)]) -> bytes:
    """Rend le corps, une fois le message reconnu authentique, récent et jamais vu."""

    def refuser(code: str, message: str) -> ErreurMetier:
        action = "retour" if requete.url.path.startswith("/agent/retours") else "extraction"
        journaliser(bdd, None, action, f"message refusé : {code}", "refus", agent=True)
        bdd.commit()
        return ErreurMetier(401, code, message)

    horodatage, numero, signature = (
        requete.headers.get(f"x-agent-{n}", "") for n in ("horodatage", "numero", "signature"))
    if not (re.fullmatch(r"[0-9]{10}", horodatage) and re.fullmatch(r"[0-9a-f-]{36}", numero)
            and re.fullmatch(r"[0-9a-f]{64}", signature)):
        raise refuser("signature_absente", "Message non signé ou mal formé.")
    chemin = requete.scope.get("raw_path", requete.url.path.encode()).split(b"?")[0].decode("latin-1")
    if requete.url.query:
        chemin += f"?{requete.url.query}"
    attendue = signer(reglages.secret, requete.method, chemin, horodatage, numero, corps)
    if not hmac.compare_digest(attendue, signature):
        raise refuser("signature_invalide", "Signature invalide : message modifié ou secret différent.")
    maintenant = horloge.maintenant()
    if abs(maintenant.timestamp() - int(horodatage)) > FENETRE.total_seconds():
        raise refuser("message_perime", "Horodatage hors de la fenêtre de 5 minutes. Vérifiez l'heure des machines.")
    # Le numéro n'est enregistré qu'ici : un inconnu ne peut ni remplir la table, ni brûler un numéro.
    bdd.execute(delete(MessageAgent).where(MessageAgent.recu_le < maintenant - CONSERVATION))
    bdd.add(MessageAgent(numero=numero, recu_le=maintenant))
    try:
        bdd.commit()
    except IntegrityError:
        bdd.rollback()
        raise refuser("message_rejoue", "Message déjà reçu.") from None
    return corps


Signe = Annotated[bytes, Depends(message_signe)]


def lire[M: BaseModel](modele: type[M], corps: bytes) -> M:
    try:
        return modele.model_validate_json(corps)
    except ValidationError as e:
        p = e.errors(include_input=False)[0]
        champ = ".".join(str(x) for x in p["loc"] if isinstance(x, int) or x in modele.model_fields)
        raise refus_metier("message_invalide", f"Message non conforme{f' ({champ})' if champ else ''}.") from None


# --- Routes -----------------------------------------------------------------------------------------------------------

routeur = APIRouter()


class Ordre(schemas.Modele):
    id: str
    lancee_le: schemas.DateIso


class Ordres(BaseModel):
    extraction: Ordre | None


class Retour(BaseModel):
    """Le strict nécessaire pour retrouver la consultation : ni auteur, ni contenu du cas."""

    id: str
    empreinte: str | None  # Nulle pour un cas qui ne vient pas de COMPUCLINIC.
    cas_code: str
    champ: str
    description: str


class Retours(BaseModel):
    retours: list[Retour]


class ReponseRetour(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reponse: schemas.Saisi(1, 1000)


class RetourTraite(BaseModel):
    id: str
    traitee_le: schemas.DateIso


@routeur.get("/agent/ordres", response_model=Ordres)
def ordres(_: Signe, bdd: Bdd):
    return {"extraction": ingestion.prendre_ordre(bdd)}


@routeur.post("/ingestion/cases", response_model=ingestion.BilanLot)
def recevoir_cas(corps: Signe, bdd: Bdd):
    return ingestion.integrer(bdd, lire(ingestion.Lot, corps))


@routeur.post("/agent/extractions/{identifiant}/fin", response_model=schemas.Extraction)
def finir(identifiant: str, corps: Signe, bdd: Bdd):
    return ingestion.terminer_extraction(bdd, identifiant, lire(ingestion.FinExtraction, corps))


@routeur.get("/agent/retours", response_model=Retours)
def retours(_: Signe, bdd: Bdd):
    """Tout ce qui n'est pas encore traité, déjà transmis compris : une réponse perdue est simplement redemandée."""
    requete = (select(Incoherence, Cas).join(Cas, Cas.id == Incoherence.cas_id).where(Incoherence.traitee_le.is_(None))
               .order_by(Incoherence.signalee_le, Incoherence.id).limit(RETOURS_MAX))
    lignes = bdd.execute(requete).all()
    for i, cas in lignes:
        if not i.transmise_le:
            i.transmise_le = horloge.maintenant()
            journaliser(bdd, None, "retour", f"{cas.code} : transmis", agent=True)
    bdd.commit()
    return {"retours": [Retour(id=i.id, empreinte=c.empreinte_consultation, cas_code=c.code, champ=i.champ,
                               description=i.description) for i, c in lignes]}


@routeur.post("/agent/retours/{identifiant}", response_model=RetourTraite)
def retour_traite(identifiant: str, corps: Signe, bdd: Bdd):
    reponse = lire(ReponseRetour, corps).reponse
    if ingestion.contient_identifiant(reponse):
        raise refus_metier("identifiant_detecte", "La réponse contient un téléphone ou un e-mail.")
    i = bdd.get(Incoherence, identifiant)
    if not i:
        raise introuvable("Retour")
    if not i.traitee_le:  # Répéter la demande ne change ni la date, ni la réponse.
        i.traitee_le = horloge.maintenant()
        i.transmise_le = i.transmise_le or i.traitee_le
        i.reponse = reponse
        journaliser(bdd, None, "retour", f"{bdd.get(Cas, i.cas_id).code} : traité", agent=True)
        bdd.commit()
    return {"id": i.id, "traitee_le": i.traitee_le}


def creer_canal() -> FastAPI:
    # Ni documentation, ni schéma publiés : le canal ne montre que ses routes signées.
    canal = FastAPI(title="CasClinique, canal COMPUCLINIC", openapi_url=None)
    erreurs.installer(canal)
    canal.include_router(routeur)
    return canal


app = creer_canal()
