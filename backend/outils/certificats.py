"""Certificats du canal pour la démonstration : python -m outils.certificats [--remplacer] [--nom canal.exemple.org]

Crée une autorité locale, un certificat serveur et un certificat agent dans backend/certificats/ (ignoré par git).
"""

import argparse
import ipaddress
import os
from datetime import timedelta
from pathlib import Path

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID

from app import horloge

DOSSIER = Path(__file__).parent.parent / "certificats"
JOURS_AUTORITE, JOURS_CERTIFICAT = 90, 30
NOMS_SERVEUR = ("localhost", "127.0.0.1", "canal")


def _nom(texte: str) -> x509.Name:
    return x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, texte)])


def _san(nom: str) -> x509.GeneralName:
    try:
        return x509.IPAddress(ipaddress.ip_address(nom))
    except ValueError:
        return x509.DNSName(nom)


def _certificat(sujet: str, cle, emetteur: x509.Name, cle_emetteur, jours: int, *, autorite: bool = False,
                noms: tuple[str, ...] = (), usage=None) -> x509.Certificate:
    maintenant = horloge.maintenant()
    c = (
        x509.CertificateBuilder().subject_name(_nom(sujet)).issuer_name(emetteur).public_key(cle.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(maintenant - timedelta(minutes=5)).not_valid_after(maintenant + timedelta(days=jours))
        .add_extension(x509.BasicConstraints(ca=autorite, path_length=0 if autorite else None), critical=True)
        .add_extension(x509.KeyUsage(
            digital_signature=not autorite, key_cert_sign=autorite, crl_sign=autorite, content_commitment=False,
            key_encipherment=False, data_encipherment=False, key_agreement=False, encipher_only=False,
            decipher_only=False), critical=True)
        .add_extension(x509.SubjectKeyIdentifier.from_public_key(cle.public_key()), critical=False)
        .add_extension(x509.AuthorityKeyIdentifier.from_issuer_public_key(cle_emetteur.public_key()), critical=False)
    )
    if noms:
        c = c.add_extension(x509.SubjectAlternativeName([_san(n) for n in noms]), critical=False)
    if usage:  # Un certificat serveur ne peut pas servir de certificat client, et inversement.
        c = c.add_extension(x509.ExtendedKeyUsage([usage]), critical=False)
    return c.sign(cle_emetteur, hashes.SHA256())


def _ecrire(dossier: Path, nom: str, cle, certificat: x509.Certificate) -> None:
    prive = cle.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
    chemin = dossier / f"{nom}.key"
    chemin.unlink(missing_ok=True)
    # Lisible par son seul propriétaire dès la création (sans effet sous Windows, où les droits du dossier comptent).
    with open(os.open(chemin, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as f:
        f.write(prive)
    (dossier / f"{nom}.crt").write_bytes(certificat.public_bytes(serialization.Encoding.PEM))


def creer(dossier: Path, *, remplacer: bool = False, noms_en_plus: tuple[str, ...] = ()) -> Path:
    existants = [f.name for n in ("autorite", "canal", "agent") for f in (dossier / f"{n}.crt", dossier / f"{n}.key")
                 if f.exists()]
    if existants and not remplacer:
        raise FileExistsError(f"Déjà présents dans {dossier} : {', '.join(existants)}. Pour les refaire : --remplacer.")
    dossier.mkdir(parents=True, exist_ok=True)
    cles = {n: ec.generate_private_key(ec.SECP256R1()) for n in ("autorite", "canal", "agent")}
    autorite, cle_autorite = _nom("CasClinique, autorité locale"), cles["autorite"]
    _ecrire(dossier, "autorite", cle_autorite, _certificat(
        "CasClinique, autorité locale", cle_autorite, autorite, cle_autorite, JOURS_AUTORITE, autorite=True))
    _ecrire(dossier, "canal", cles["canal"], _certificat(
        "canal", cles["canal"], autorite, cle_autorite, JOURS_CERTIFICAT, noms=(*NOMS_SERVEUR, *noms_en_plus),
        usage=ExtendedKeyUsageOID.SERVER_AUTH))
    _ecrire(dossier, "agent", cles["agent"], _certificat(
        "agent-compuclinic", cles["agent"], autorite, cle_autorite, JOURS_CERTIFICAT, noms=("agent-compuclinic",),
        usage=ExtendedKeyUsageOID.CLIENT_AUTH))
    return dossier


if __name__ == "__main__":
    analyse = argparse.ArgumentParser(prog="python -m outils.certificats")
    analyse.add_argument("--remplacer", action="store_true", help="remplace les certificats existants")
    analyse.add_argument("--nom", action="append", default=[], help="nom ou adresse supplémentaire du serveur")
    a = analyse.parse_args()
    try:
        creer(DOSSIER, remplacer=a.remplacer, noms_en_plus=tuple(a.nom))
    except FileExistsError as e:
        raise SystemExit(str(e)) from None
    print(f"Certificats créés dans {DOSSIER} (serveur et agent : {JOURS_CERTIFICAT} jours).\n"
          "À copier chez COMPUCLINIC : agent.crt, agent.key et autorite.crt. Garder autorite.key hors ligne.")
