"""Dialogue avec le canal de CasClinique. L'agent appelle toujours : COMPUCLINIC n'ouvre aucun port."""

import hashlib
import hmac
import json
import logging
import ssl
import time
import uuid
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

import httpx

from .anonymisation import anonymiser, identifiant_restant
from .empreinte import empreinte
from .lecture import Consultation, Source
from .structuration import structurer

journal = logging.getLogger("agent")  # Compteurs et codes seulement : jamais de contenu de consultation.
TAILLE_LOT = 5
DIFFICULTE_PROVISOIRE = 2  # Exigée par le format ; l'expert la règle avant de valider.


@dataclass(frozen=True)
class Configuration:
    url: str
    secret: str
    cle_empreinte: str
    certificat: Path
    cle: Path
    autorite: Path


class ErreurCanal(Exception):
    def __init__(self, statut: int, code: str):
        super().__init__(f"{statut} {code}")
        self.statut, self.code = statut, code


def contexte_tls(c: Configuration) -> ssl.SSLContext:
    """TLS 1.3 seulement ; le serveur doit être signé par notre autorité, et l'agent présente son certificat."""
    contexte = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)  # Vérifie par défaut le certificat et le nom du serveur.
    contexte.minimum_version = ssl.TLSVersion.TLSv1_3
    contexte.load_verify_locations(cafile=c.autorite)
    contexte.load_cert_chain(c.certificat, c.cle)
    return contexte


def entetes_signes(secret: str, methode: str, chemin: str, corps: bytes) -> dict[str, str]:
    """`chemin` comprend les paramètres éventuels. Même calcul que app/canal.py."""
    horodatage, numero = str(int(time.time())), str(uuid.uuid4())
    message = "\n".join((methode, chemin, horodatage, numero, hashlib.sha256(corps).hexdigest()))
    signature = hmac.new(secret.encode(), message.encode(), hashlib.sha256).hexdigest()
    return {"X-Agent-Horodatage": horodatage, "X-Agent-Numero": numero, "X-Agent-Signature": signature}


class Canal:
    def __init__(self, c: Configuration, http: httpx.Client | None = None, essais: int = 3, pause: float = 1.0):
        self._secret, self._essais, self._pause = c.secret, essais, pause
        # trust_env=False : un proxy défini dans l'environnement ne doit pas s'intercaler.
        self._http = http or httpx.Client(base_url=c.url, verify=contexte_tls(c), timeout=20, trust_env=False)

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self._http.close()

    def appeler(self, methode: str, chemin: str, donnees: dict | None = None) -> dict:
        """Relance après une panne réseau ou une erreur 5xx, avec un nouveau numéro et une nouvelle heure."""
        corps = b"" if donnees is None else json.dumps(donnees, ensure_ascii=False).encode()
        for essai in range(1, self._essais + 1):
            entetes = entetes_signes(self._secret, methode, chemin, corps) | {"Content-Type": "application/json"}
            try:
                r = self._http.request(methode, chemin, content=corps, headers=entetes)
                if r.status_code < 500 or essai == self._essais:
                    break
            except httpx.TransportError:
                if essai == self._essais:
                    raise
            time.sleep(self._pause * 2 ** (essai - 1))
        try:
            contenu = r.json()
        except ValueError:
            contenu = {}
        if not r.is_success:
            raise ErreurCanal(r.status_code, str(contenu.get("code", "erreur")))
        return contenu


def preparer(consultation: Consultation, cle_empreinte: str) -> dict:
    """La consultation telle qu'elle sera envoyée : rangée, anonymisée, contrôlée."""
    resultat = anonymiser(structurer(consultation), consultation)
    if identifiant_restant(resultat, consultation.identite):
        raise ValueError("identifiant encore présent")
    symptome = next((s["nom"] for s in resultat.contenu["symptomes"] if "MASQUÉ" not in s["nom"]), None)
    return {
        "empreinte": empreinte(cle_empreinte, consultation.identifiant),
        "specialite": consultation.specialite,
        "pathologie": f"{symptome[:80]} à explorer" if symptome else "À préciser",
        "difficulte": DIFFICULTE_PROVISOIRE,
        "contenu": resultat.contenu,
        "champs_suspects": resultat.suspects,
    }


def lots(source: Source, cle_empreinte: str, bilan: dict) -> Iterator[list[dict]]:
    """Prépare par petits lots et compte dans `bilan` ce qui est lu et ce qui n'a pas pu être préparé."""
    lot: list[dict] = []
    for consultation in source.consultations():
        bilan["lues"] += 1
        try:
            if consultation is None:
                raise ValueError("ligne illisible")
            lot.append(preparer(consultation, cle_empreinte))
        except Exception as e:  # Une consultation mal formée ne doit pas arrêter les autres.
            journal.warning("Consultation non préparée (%s)", type(e).__name__)
            bilan["erreurs"].append("consultation_non_preparee")
        if len(lot) == TAILLE_LOT:
            yield lot
            lot = []
    if lot:
        yield lot


def extraire(canal: Canal, source: Source, cle_empreinte: str) -> bool:
    """Exécute l'extraction demandée par l'administrateur, s'il y en a une."""
    ordre = canal.appeler("GET", "/agent/ordres")["extraction"]
    if not ordre:
        return False
    bilan: dict = {"lues": 0, "erreurs": []}
    try:
        for numero, lot in enumerate(lots(source, cle_empreinte, bilan)):
            recu = canal.appeler("POST", "/ingestion/cases", {
                "extraction_id": ordre["id"], "lot": numero, "source_fictive": source.fictive, "cas": lot})
            journal.info("Lot %d : %d créés, %d doublons, %d refusés", numero, recu["crees"], recu["doublons"],
                         recu["refuses"])
    except (ErreurCanal, httpx.TransportError):
        raise
    except Exception as e:  # Lecture de la base impossible : le dire à l'administrateur plutôt que se taire.
        journal.error("Base illisible (%s)", type(e).__name__)
        bilan["erreurs"].append("base_illisible")
    fin = canal.appeler("POST", f"/agent/extractions/{ordre['id']}/fin",
                        {"consultations_lues": bilan["lues"], "erreurs": bilan["erreurs"]})
    journal.info("Extraction %s : %d lues, %d créées, %d doublons", fin["statut"], fin["consultations_lues"],
                 fin["cas_crees"], fin["doublons_ignores"])
    return True


def traiter_retours(canal: Canal, source: Source) -> int:
    """L'enregistrement local précède la confirmation : une coupure entre les deux fait seulement recommencer."""
    retours = canal.appeler("GET", "/agent/retours")["retours"]
    for retour in retours:
        canal.appeler("POST", f"/agent/retours/{retour['id']}", {"reponse": source.traiter_retour(retour)})
    if retours:
        journal.info("%d retours traités", len(retours))
    return len(retours)


def passer(canal: Canal, source: Source, cle_empreinte: str) -> bool:
    """Un tour complet. Une panne de l'extraction n'empêche pas de traiter les retours."""
    reussi = True
    for tache in (lambda: extraire(canal, source, cle_empreinte), lambda: traiter_retours(canal, source)):
        try:
            tache()
        except ErreurCanal as e:
            journal.error("Refus du canal : %s", e)
            reussi = False
        except Exception as e:
            journal.error("Échec du passage (%s)", type(e).__name__)
            reussi = False
    return reussi
