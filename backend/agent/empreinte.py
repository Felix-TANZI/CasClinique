"""Reconnaît une consultation déjà extraite sans jamais envoyer son identifiant."""

import hashlib
import hmac


def empreinte(cle: str, identifiant: str) -> str:
    """HMAC et non simple hachage : sans la clé, essayer tous les identifiants possibles ne donne rien."""
    return hmac.new(cle.encode(), identifiant.strip().encode(), hashlib.sha256).hexdigest()
