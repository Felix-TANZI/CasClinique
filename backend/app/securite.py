"""Mots de passe (Argon2id), jetons JWT et contrôle des rôles."""

from datetime import datetime, timedelta
from typing import Annotated

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import delete
from sqlalchemy.orm import Session

from . import horloge
from .bdd import session_bdd
from .config import reglages
from .erreurs import ErreurMetier, interdit
from .modeles import Compte, Jeton, nouvel_id

_argon = PasswordHasher()
Bdd = Annotated[Session, Depends(session_bdd)]
Porteur = Annotated[HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))]


def hacher(mot_de_passe: str) -> str:
    return _argon.hash(mot_de_passe)


def verifier(empreinte: str, mot_de_passe: str) -> bool:
    try:
        return _argon.verify(empreinte, mot_de_passe)
    except (VerificationError, InvalidHashError):
        return False


def creer_jeton(bdd: Session, compte: Compte) -> tuple[str, datetime]:
    maintenant = horloge.maintenant()
    expire = maintenant + timedelta(minutes=reglages().duree_jeton_minutes)
    bdd.execute(delete(Jeton).where(Jeton.expire_le <= maintenant))
    jti = nouvel_id()
    bdd.add(Jeton(jti=jti, compte_id=compte.id, expire_le=expire))
    contenu = {"sub": compte.id, "jti": jti, "iat": maintenant, "exp": expire}
    return jwt.encode(contenu, reglages().jwt_secret, algorithm="HS256"), expire


def lire_jeton(brut: str) -> str | None:
    """Rend le jti si la signature est bonne. L'expiration est contrôlée en base, avec horloge.maintenant()."""
    try:
        options = {"verify_exp": False, "verify_iat": False, "require": ["sub", "jti", "exp"]}
        return jwt.decode(brut, reglages().jwt_secret, algorithms=["HS256"], options=options)["jti"]
    except jwt.InvalidTokenError:
        return None


def revoquer(bdd: Session, compte_id: str) -> None:
    bdd.execute(delete(Jeton).where(Jeton.compte_id == compte_id))


def utilisateur_courant(bdd: Bdd, porteur: Porteur) -> Compte:
    jti = lire_jeton(porteur.credentials) if porteur else None
    jeton = bdd.get(Jeton, jti) if jti else None
    compte = bdd.get(Compte, jeton.compte_id) if jeton else None
    if not jeton or not compte or not compte.actif or jeton.expire_le <= horloge.maintenant():
        raise ErreurMetier(401, "non_connecte", "Votre session a expiré. Reconnectez-vous.")
    return compte


def exiger(*roles: str):
    def controle(compte: Annotated[Compte, Depends(utilisateur_courant)]) -> Compte:
        if compte.role not in roles:
            raise interdit("Votre rôle ne permet pas cette action.")
        return compte

    return controle


# À utiliser comme type de paramètre dans les routes.
Connecte = Annotated[Compte, Depends(utilisateur_courant)]
Apprenant = Annotated[Compte, Depends(exiger("apprenant"))]
Expert = Annotated[Compte, Depends(exiger("expert"))]
Admin = Annotated[Compte, Depends(exiger("administrateur"))]
Lecteur = Annotated[Compte, Depends(exiger("expert", "administrateur"))]
