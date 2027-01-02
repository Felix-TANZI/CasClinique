"""Preuves de sécurité du canal : python -m outils.demo_securite

Lance un vrai canal mTLS sur un port libre de 127.0.0.1, avec une base et des certificats temporaires, puis l'arrête.
Ne touche ni à la base, ni aux certificats du projet. Toutes les données sont fictives.
"""

import logging
import re
import secrets
import socket
import ssl
import sys
import tempfile
import threading
import time
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass, replace
from pathlib import Path

import httpx
import uvicorn
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from agent.client import Canal, Configuration, entetes_signes, passer
from agent.fausse_base import creer as creer_fausse_base
from agent.lecture import Source, ouvrir
from app.bdd import Base, creer_moteur, session_bdd
from app.canal import ReglagesCanal, creer_canal, reglages_canal, signer
from app.ingestion import lancer_extraction
from app.lancer_canal import configurer
from app.modeles import Cas, Compte, Extraction, Specialite
from outils.certificats import creer as creer_certificats


@dataclass
class Banc:
    agent: Configuration
    base: sessionmaker[Session]
    source: Source
    port: int


@contextmanager
def banc(dossier: Path) -> Iterator[Banc]:
    """Un canal complet et jetable. Sert aussi au test de bout en bout."""
    certificats = creer_certificats(dossier / "certificats")
    moteur = creer_moteur(f"sqlite:///{(dossier / 'canal.db').as_posix()}")
    Base.metadata.create_all(moteur)
    fabrique = sessionmaker(moteur, expire_on_commit=False)
    with fabrique() as bdd:
        bdd.add_all(Specialite(id=nom.lower(), nom=nom) for nom in ("Infectiologie", "Cardiologie"))
        bdd.add(Compte(identifiant="admin", identifiant_cle="admin", nom_affiche="Administrateur",
                       role="administrateur", empreinte="aucun mot de passe : compte de démonstration"))
        bdd.commit()

    def session():
        with fabrique() as bdd:
            yield bdd

    prise = socket.create_server(("127.0.0.1", 0))
    port = prise.getsockname()[1]
    reglages = ReglagesCanal(
        _env_file=None, secret=secrets.token_hex(32), hote="127.0.0.1", port=port,
        autorite=certificats / "autorite.crt", certificat=certificats / "canal.crt", cle=certificats / "canal.key")
    canal = creer_canal()
    canal.dependency_overrides |= {session_bdd: session, reglages_canal: lambda: reglages}
    serveur = uvicorn.Server(configurer(reglages, canal, log_level="critical"))
    fil = threading.Thread(target=serveur.run, kwargs={"sockets": [prise]}, daemon=True)
    fil.start()
    try:
        echeance = time.monotonic() + 15
        while not serveur.started:
            if not fil.is_alive() or time.monotonic() > echeance:
                raise RuntimeError("Le canal de démonstration n'a pas démarré.")
            time.sleep(0.05)
        source = ouvrir(creer_fausse_base(dossier / "fausse_compuclinic.db"))
        yield Banc(Configuration(f"https://127.0.0.1:{port}", reglages.secret, secrets.token_hex(32),
                                 certificats / "agent.crt", certificats / "agent.key", certificats / "autorite.crt"),
                   fabrique, source, port)
    finally:
        serveur.should_exit = True
        fil.join(10)
        prise.close()
        moteur.dispose()


def extraire(b: Banc, configuration: Configuration | None = None) -> Extraction:
    """L'administrateur lance, l'agent passe une fois ; rend l'extraction telle que le serveur l'a enregistrée."""
    c = configuration or b.agent
    with b.base() as bdd:
        identifiant = lancer_extraction(bdd, bdd.scalars(select(Compte)).one()).id
    with Canal(c) as canal:
        passer(canal, b.source, c.cle_empreinte)
    with b.base() as bdd:
        return bdd.get(Extraction, identifiant)


def identifiants_fictifs(source: Source) -> set[str]:
    """Tout ce qui désigne quelqu'un dans la fausse base, mot par mot."""
    valeurs: set[str] = set()
    for c in source.consultations():
        i = c.identite
        valeurs |= {*i.telephones, *i.emails, *i.numeros, str(i.date_naissance)}
        valeurs |= {m for t in i.noms for m in re.findall(r"[\w']{3,}", t)}  # Prénoms compris
        # Dans une adresse, « quartier » ou « rue » n'identifient personne : on garde les noms propres inventés.
        valeurs |= {m for t in i.lieux for m in re.findall(r"\w+", t) if "fic" in m.lower()} | set(i.lieux)
    return {v.casefold() for v in valeurs}


def fuites(source: Source, texte: str) -> list[str]:
    return [v for v in identifiants_fictifs(source) if re.search(rf"(?<!\w){re.escape(v)}(?!\w)", texte.casefold())]


def textes_recus(b: Banc) -> str:
    with b.base() as bdd:
        return "\n".join(f"{c.motif} {c.pathologie} {c.contenu} {c.champs_suspects}" for c in bdd.scalars(select(Cas)))


@contextmanager
def ecoute(port: int) -> Iterator[tuple[int, bytearray]]:
    """Relais placé entre l'agent et le canal : il voit passer les octets, comme un espion sur le réseau."""
    vus = bytearray()
    entree = socket.create_server(("127.0.0.1", 0))

    def copier(de: socket.socket, vers: socket.socket) -> None:
        try:
            while octets := de.recv(65536):
                vus.extend(octets)
                vers.sendall(octets)
        except OSError:
            pass
        finally:
            for s in (de, vers):
                s.close()

    def accepter() -> None:
        while True:
            try:
                client, _ = entree.accept()
            except OSError:
                return
            serveur = socket.create_connection(("127.0.0.1", port))
            for sens in ((client, serveur), (serveur, client)):
                threading.Thread(target=copier, args=sens, daemon=True).start()

    threading.Thread(target=accepter, daemon=True).start()
    try:
        yield entree.getsockname()[1], vus
    finally:
        entree.close()


# --- Preuves : chacune rend un détail à afficher, ou lève AssertionError ----------------------------------------------


def verifier(condition: bool, detail: str) -> None:
    if not condition:  # Et non `assert`, que l'option -O de Python supprime.
        raise AssertionError(detail)


def sans_certificat(b: Banc) -> str:
    contexte = ssl.create_default_context(cafile=b.agent.autorite)
    try:
        with httpx.Client(verify=contexte, trust_env=False) as c:
            entetes = entetes_signes(b.agent.secret, "GET", "/agent/ordres", b"")
            r = c.get(f"{b.agent.url}/agent/ordres", headers=entetes)
    except httpx.TransportError:
        return "connexion coupée, aucune réponse, même avec une signature valable"
    raise AssertionError(f"réponse {r.status_code} obtenue")


def tls_1_2(b: Banc) -> str:
    contexte = ssl.create_default_context(cafile=b.agent.autorite)
    contexte.load_cert_chain(b.agent.certificat, b.agent.cle)
    contexte.maximum_version = ssl.TLSVersion.TLSv1_2
    try:
        with (socket.create_connection(("127.0.0.1", b.port), 5) as s,
              contexte.wrap_socket(s, server_hostname="127.0.0.1")):
            pass
    except (ssl.SSLError, ConnectionError):
        return "négociation refusée, même avec le bon certificat"
    raise AssertionError("TLS 1.2 accepté")


def _envoyer(c: Canal, corps: bytes, entetes: dict) -> httpx.Response:
    return c._http.post("/agent/retours/inconnu", content=corps, headers=entetes)


def _attendre(r: httpx.Response, code: str) -> str:
    verifier(r.status_code == 401 and r.json()["code"] == code, f"{r.status_code} {r.text}")
    return f"401 {code}"


def modifie(b: Banc) -> str:
    corps = b'{"reponse":"message original"}'
    with Canal(b.agent) as c:
        entetes = entetes_signes(b.agent.secret, "POST", "/agent/retours/inconnu", corps)
        return _attendre(_envoyer(c, corps.replace(b"original", b"modifie!"), entetes), "signature_invalide")


def rejoue(b: Banc) -> str:
    corps = b'{"reponse":"message original"}'
    with Canal(b.agent) as c:
        entetes = entetes_signes(b.agent.secret, "POST", "/agent/retours/inconnu", corps)
        premier = _envoyer(c, corps, entetes)
        verifier(premier.status_code == 404, f"premier envoi : {premier.status_code}")  # Authentique, retour inexistant
        return _attendre(_envoyer(c, corps, entetes), "message_rejoue")


def ancien(b: Banc) -> str:
    horodatage, numero = str(int(time.time()) - 600), "00000000-0000-4000-8000-000000000000"
    signature = signer(b.agent.secret, "GET", "/agent/ordres", horodatage, numero, b"")
    with Canal(b.agent) as c:
        r = c._http.get("/agent/ordres", headers={"X-Agent-Horodatage": horodatage, "X-Agent-Numero": numero,
                                                  "X-Agent-Signature": signature})
        return _attendre(r, "message_perime")


def capture_illisible(b: Banc) -> str:
    with ecoute(b.port) as (port, vus):
        e = extraire(b, replace(b.agent, url=f"https://127.0.0.1:{port}"))
    verifier(e.cas_crees > 0, f"aucun cas créé ({e.statut})")
    for mot in (b"/ingestion/cases", b"motif", b"X-Agent-Signature", b"contenu"):
        verifier(mot not in vus, f"{mot.decode()} lisible sur le réseau")
    return f"{len(vus)} octets interceptés pendant une extraction de {e.cas_crees} cas, aucun mot du message lisible"


def sans_identifiant(b: Banc) -> str:
    recu = textes_recus(b)
    trouves = fuites(b.source, recu)
    verifier(bool(recu) and not trouves, f"{len(trouves)} identifiants retrouvés")
    return f"{len(identifiants_fictifs(b.source))} noms, numéros, e-mails et lieux cherchés dans la base, 0 trouvé"


def sans_doublon(b: Banc) -> str:
    with b.base() as bdd:
        avant = len(bdd.scalars(select(Cas.id)).all())
    e = extraire(b)
    with b.base() as bdd:
        apres = len(bdd.scalars(select(Cas.id)).all())
    verifier(avant == apres == e.doublons_ignores and e.cas_crees == 0, f"{avant} puis {apres} cas")
    return f"{e.consultations_lues} consultations relues, {e.doublons_ignores} doublons ignorés, 0 cas créé"


PREUVES: tuple[tuple[str, Callable[[Banc], str]], ...] = (
    ("Client sans certificat refusé", sans_certificat),
    ("TLS 1.2 refusé", tls_1_2),
    ("Message modifié refusé", modifie),
    ("Message rejoué refusé", rejoue),
    ("Horodatage ancien refusé", ancien),
    ("Capture réseau illisible", capture_illisible),
    ("Contenu reçu sans identifiant", sans_identifiant),
    ("Seconde extraction sans doublon", sans_doublon),
)


def principal() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    logging.disable(logging.CRITICAL)
    print("Démonstration du canal COMPUCLINIC (données fictives, base temporaire)")
    echecs = 0
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as dossier, banc(Path(dossier)) as b:
        for titre, preuve in PREUVES:
            try:
                etat, detail = "OK   ", preuve(b)
            except Exception as e:
                etat, detail = "ÉCHEC", f"{type(e).__name__} : {e}"
                echecs += 1
            print(f"[{etat}] {titre} : {detail}")
    print("Toutes les preuves sont réunies." if not echecs else f"{echecs} preuve(s) en échec.")
    return 1 if echecs else 0


if __name__ == "__main__":
    raise SystemExit(principal())
