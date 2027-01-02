"""Lance le canal : python -m app.lancer_canal. TLS 1.3 et certificat client obligatoires.

Ne pas lancer `uvicorn app.canal:app` directement : ces deux protections seraient perdues.
"""

import os
import secrets
import ssl

import uvicorn

from .canal import ReglagesCanal, app, reglages_canal


def configurer(reglages: ReglagesCanal, application=app, **options) -> uvicorn.Config:
    fichiers = {"CANAL_CERTIFICAT": reglages.certificat, "CANAL_CLE": reglages.cle, "CANAL_AUTORITE": reglages.autorite}
    if absents := [f"{nom} ({chemin})" for nom, chemin in fichiers.items() if not chemin.is_file()]:
        raise RuntimeError(f"Fichiers introuvables : {', '.join(absents)}. Créez-les : python -m outils.certificats")
    config = uvicorn.Config(
        application, host=reglages.hote, port=reglages.port, ssl_certfile=str(reglages.certificat),
        ssl_keyfile=str(reglages.cle), ssl_ca_certs=str(reglages.autorite), ssl_cert_reqs=ssl.CERT_REQUIRED,
        proxy_headers=False, server_header=False, limit_concurrency=50, **{"log_level": "info", **options},
    )
    config.load()
    if config.ssl is None or config.ssl.verify_mode != ssl.CERT_REQUIRED:
        raise RuntimeError("Le certificat client n'est pas exigé : démarrage refusé.")
    config.ssl.minimum_version = ssl.TLSVersion.TLSv1_3
    return config


if __name__ == "__main__":
    # Le socle exige JWT_SECRET pour lire DATABASE_URL. Le canal n'émet aucun jeton : il reçoit une valeur sans usage,
    # et la vraie clé n'a pas à lui être confiée.
    os.environ["JWT_SECRET"] = secrets.token_hex(32)
    try:
        uvicorn.Server(configurer(reglages_canal())).run()
    except RuntimeError as e:
        raise SystemExit(str(e)) from None
