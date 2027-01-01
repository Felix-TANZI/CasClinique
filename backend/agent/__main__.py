"""Agent côté COMPUCLINIC : python -m agent [--une-fois]. Réglages : voir .env.agent.example."""

import argparse
import logging
import os
import time
from pathlib import Path

from .client import Canal, Configuration, passer
from .lecture import ouvrir


def charger_env(fichier: Path) -> None:
    """Lignes CLE=valeur. Une variable déjà définie dans l'environnement est conservée."""
    if fichier.is_file():
        for ligne in fichier.read_text(encoding="utf-8-sig").splitlines():
            cle, egal, valeur = ligne.partition("=")
            if egal and not cle.lstrip().startswith("#"):
                os.environ.setdefault(cle.strip(), valeur.strip().strip("\"'"))


def configuration() -> tuple[Configuration, Path, float]:
    noms = "AGENT_URL AGENT_SECRET AGENT_CLE_EMPREINTE AGENT_CERTIFICAT AGENT_CLE AGENT_AUTORITE AGENT_BASE".split()
    if manquantes := [n for n in noms if not os.environ.get(n)]:
        raise SystemExit(f"Réglages absents : {', '.join(manquantes)}. Voir .env.agent.example.")
    url, secret, cle_empreinte, certificat, cle, autorite, base = (os.environ[n] for n in noms)
    if not url.startswith("https://"):
        raise SystemExit("AGENT_URL doit commencer par https://.")
    if min(len(secret), len(cle_empreinte)) < 32 or secret == cle_empreinte:
        raise SystemExit("AGENT_SECRET et AGENT_CLE_EMPREINTE : 32 caractères au minimum, et deux valeurs différentes.")
    if absents := [n for n, f in (("AGENT_CERTIFICAT", certificat), ("AGENT_CLE", cle), ("AGENT_AUTORITE", autorite))
                   if not Path(f).is_file()]:
        raise SystemExit(f"Fichiers introuvables : {', '.join(absents)}. Voir outils/certificats.py.")
    try:
        intervalle = max(2.0, float(os.environ.get("AGENT_INTERVALLE") or 10))
    except ValueError:
        raise SystemExit("AGENT_INTERVALLE doit être un nombre de secondes.") from None
    c = Configuration(url, secret, cle_empreinte, Path(certificat), Path(cle), Path(autorite))
    return c, Path(base), intervalle


def principal() -> int:
    analyse = argparse.ArgumentParser(prog="python -m agent", description="Agent d'extraction côté COMPUCLINIC.")
    analyse.add_argument("--une-fois", action="store_true", help="un seul passage, puis arrêt")
    une_fois = analyse.parse_args().une_fois
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    charger_env(Path(".env.agent"))
    reglages, base, intervalle = configuration()
    try:
        source = ouvrir(base)
    except FileNotFoundError as e:
        raise SystemExit(str(e)) from None
    with Canal(reglages) as canal:
        try:
            while True:
                reussi = passer(canal, source, reglages.cle_empreinte)
                if une_fois:
                    return 0 if reussi else 1
                time.sleep(intervalle)
        except KeyboardInterrupt:
            return 0


if __name__ == "__main__":
    raise SystemExit(principal())
