"""Règles des comptes, des spécialités et de la connexion."""

from datetime import datetime, timedelta
from functools import lru_cache
from threading import Lock

from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import horloge, schemas, securite
from .audit import journaliser
from .erreurs import ErreurMetier, conflit, introuvable, refus_metier
from .modeles import Cas, Compte, EvenementAudit, Jeton, Specialite, nouvel_id
from .texte import normaliser, uniques


def _cle(identifiant: str) -> str:
    return identifiant.strip().lower()


# --- Connexion -------------------------------------------------------------


class LimiteurEssais:
    """Échecs de connexion récents, en mémoire : suppose un seul processus uvicorn."""

    def __init__(self, maximum: int = 10, fenetre: timedelta = timedelta(minutes=5), taille: int = 10_000):
        self.maximum, self.fenetre, self.taille = maximum, fenetre, taille
        self._essais: dict[str, list[datetime]] = {}
        self._verrou = Lock()

    def reserver(self, cle: str) -> None:
        """Compte l'essai avant le calcul Argon2, sinon des essais simultanés dépasseraient la limite."""
        maintenant = horloge.maintenant()
        with self._verrou:
            recents = [d for d in self._essais.get(cle, []) if d > maintenant - self.fenetre]
            if len(recents) >= self.maximum:
                raise ErreurMetier(429, "trop_d_essais", "Trop d'essais de connexion. Réessayez dans cinq minutes.")
            self._essais.pop(cle, None)  # Remis en fin de dictionnaire : le plus ancien reste en tête.
            if len(self._essais) >= self.taille:
                del self._essais[next(iter(self._essais))]
            self._essais[cle] = [*recents, maintenant]

    def oublier(self, cle: str) -> None:
        with self._verrou:
            self._essais.pop(cle, None)

    def vider(self) -> None:
        with self._verrou:
            self._essais.clear()


essais = LimiteurEssais()


@lru_cache
def _empreinte_factice() -> str:
    return securite.hacher(nouvel_id())


def ouvrir_session(bdd: Session, saisie: schemas.Connexion) -> schemas.SessionOuverte:
    cle = _cle(saisie.identifiant)
    essais.reserver(cle)
    compte = bdd.scalar(select(Compte).where(Compte.identifiant_cle == cle))
    # Même calcul que le compte existe ou non, pour ne pas le révéler par la durée.
    factice = _empreinte_factice()
    correct = securite.verifier(compte.empreinte if compte else factice, saisie.mot_de_passe)
    if not correct or not compte or not compte.actif:
        # Un identifiant inconnu n'est pas recopié : ce peut être un mot de passe saisi au mauvais endroit.
        journaliser(bdd, compte, "connexion", "session", "refus")
        bdd.commit()
        raise ErreurMetier(401, "identifiants_invalides", "Identifiant ou mot de passe incorrect.")
    essais.oublier(cle)
    jeton, expire_le = securite.creer_jeton(bdd, compte)
    compte.derniere_connexion = horloge.maintenant()
    journaliser(bdd, compte, "connexion", "session")
    bdd.commit()
    return schemas.SessionOuverte(jeton=jeton, expire_le=expire_le, utilisateur=compte)


def fermer_session(bdd: Session, brut: str | None) -> None:
    if jti := securite.lire_jeton(brut) if brut else None:
        bdd.execute(delete(Jeton).where(Jeton.jti == jti))
        bdd.commit()


# --- Comptes ---------------------------------------------------------------


def _refuser_nuls(saisie: schemas.Modele, *champs: str) -> None:
    """Ces champs peuvent être absents d'une modification, mais pas nuls."""
    for champ in champs:
        if champ in saisie.model_fields_set and getattr(saisie, champ) is None:
            raise refus_metier("saisie_invalide", f"{champ} : saisie invalide.")


def _valider(bdd: Session, erreur: ErreurMetier) -> None:
    """Deux écritures simultanées : la contrainte d'unicité tranche et la seconde reçoit `erreur`."""
    try:
        bdd.commit()
    except IntegrityError:
        bdd.rollback()
        raise erreur from None


def _specialite_pour_role(bdd: Session, role: str, specialite_id: str | None) -> str | None:
    if role != "expert":
        return None
    if not specialite_id:
        raise refus_metier("specialite_requise", "Un expert doit avoir une spécialité.")
    if not bdd.get(Specialite, specialite_id):
        raise refus_metier("specialite_inconnue", "Cette spécialité n'existe pas.")
    return specialite_id


def ajouter_utilisateur(bdd: Session, admin: Compte, saisie: schemas.SaisieUtilisateur) -> Compte:
    if saisie.role == "expert" and saisie.specialite_id is None:
        raise refus_metier("saisie_invalide", "specialite_id : Un expert doit avoir une spécialité.")
    specialite_id = _specialite_pour_role(bdd, saisie.role, saisie.specialite_id)
    cle, pris = _cle(saisie.identifiant), conflit("identifiant_pris", "Cet identifiant est déjà utilisé.")
    if bdd.scalar(select(Compte.id).where(Compte.identifiant_cle == cle)):
        raise pris
    compte = Compte(
        id=nouvel_id(), identifiant=saisie.identifiant, identifiant_cle=cle, nom_affiche=saisie.nom_affiche,
        role=saisie.role, specialite_id=specialite_id, actif=True, empreinte=securite.hacher(saisie.mot_de_passe),
    )
    bdd.add(compte)
    journaliser(bdd, admin, "compte", compte.identifiant)
    _valider(bdd, pris)
    return compte


def modifier_utilisateur(bdd: Session, admin: Compte, id: str, saisie: schemas.ModificationUtilisateur) -> Compte:
    _refuser_nuls(saisie, "nom_affiche", "role", "actif")
    compte = bdd.get(Compte, id)
    if not compte:
        raise introuvable("Compte")
    role = saisie.role or compte.role
    actif = compte.actif if saisie.actif is None else saisie.actif
    if compte.id == admin.id and (not actif or role != "administrateur"):
        raise conflit("propre_compte", "Vous ne pouvez ni désactiver ni rétrograder votre propre compte.")
    voulue = saisie.specialite_id if "specialite_id" in saisie.model_fields_set else compte.specialite_id
    compte.specialite_id = _specialite_pour_role(bdd, role, voulue)
    compte.role, compte.actif = role, actif
    compte.nom_affiche = saisie.nom_affiche or compte.nom_affiche
    if not actif:
        securite.revoquer(bdd, compte.id)
    journaliser(bdd, admin, "compte", compte.identifiant)
    bdd.commit()
    return compte


# --- Spécialités -----------------------------------------------------------


def _vue(s: Specialite, nombre_cas: int, pathologies: list[str] | None = None) -> schemas.Specialite:
    return schemas.Specialite(
        id=s.id, nom=s.nom, pathologies=s.pathologies if pathologies is None else pathologies,
        nombre_cas=nombre_cas, active=s.active,
    )


def _compter(bdd: Session, s: Specialite) -> schemas.Specialite:
    return _vue(s, bdd.scalar(select(func.count()).select_from(Cas).where(Cas.specialite_id == s.id)) or 0)


def lister_specialites(bdd: Session, compte: Compte) -> list[schemas.Specialite]:
    """Les pathologies d'une spécialité restreindraient la réponse : l'apprenant ne les reçoit pas."""
    lignes = bdd.execute(select(Cas.specialite_id, func.count()).group_by(Cas.specialite_id))
    nombres = {id: nombre for id, nombre in lignes}
    masque = [] if compte.role == "apprenant" else None
    toutes = sorted(bdd.scalars(select(Specialite)), key=lambda s: normaliser(s.nom))
    return [_vue(s, nombres.get(s.id, 0), masque) for s in toutes]


def _nom_pris() -> ErreurMetier:
    return conflit("specialite_existante", "Une spécialité porte déjà ce nom.")


def _exiger_nom_libre(bdd: Session, nom: str, sauf: str | None = None) -> set[str]:
    """Rend les id existants. Sous PostgreSQL, le verrou fait attendre un renommage simultané."""
    lignes = bdd.execute(
        select(Specialite.id, Specialite.nom).order_by(Specialite.id).with_for_update(key_share=True)
    ).all()
    if any(id != sauf and normaliser(existant) == normaliser(nom) for id, existant in lignes):
        raise _nom_pris()
    return {id for id, _ in lignes}


def ajouter_specialite(bdd: Session, admin: Compte, saisie: schemas.SaisieSpecialite) -> schemas.Specialite:
    pris = _exiger_nom_libre(bdd, saisie.nom)
    # Le relais du frontend refuse plus de 80 caractères dans une adresse.
    id = normaliser(saisie.nom).replace(" ", "-")[:60].strip("-") or "specialite"
    if id in pris:
        id = f"{id[:51]}-{nouvel_id()[:8]}"
    specialite = Specialite(id=id, nom=saisie.nom, pathologies=uniques(saisie.pathologies), active=True)
    bdd.add(specialite)
    journaliser(bdd, admin, "specialite", id)
    _valider(bdd, _nom_pris())
    return _compter(bdd, specialite)


def modifier_specialite(
    bdd: Session, admin: Compte, id: str, saisie: schemas.ModificationSpecialite
) -> schemas.Specialite:
    _refuser_nuls(saisie, "nom", "pathologies", "active")
    specialite = bdd.get(Specialite, id)
    if not specialite:
        raise introuvable("Spécialité")
    if saisie.nom is not None:
        _exiger_nom_libre(bdd, saisie.nom, id)
        specialite.nom = saisie.nom
    if saisie.pathologies is not None:
        specialite.pathologies = uniques(saisie.pathologies)
    if saisie.active is not None:
        specialite.active = saisie.active
    journaliser(bdd, admin, "specialite", id)
    bdd.commit()
    return _compter(bdd, specialite)


# --- Audit -----------------------------------------------------------------


def lire_audit(bdd: Session, action: str | None, page: int, taille: int) -> schemas.PageAudit:
    condition = [EvenementAudit.action == action] if action else []
    total = bdd.scalar(select(func.count()).select_from(EvenementAudit).where(*condition)) or 0
    lignes = bdd.scalars(
        select(EvenementAudit).where(*condition).order_by(EvenementAudit.numero.desc())
        .offset((page - 1) * taille).limit(taille)
    )
    elements = [
        schemas.EvenementAudit(id=str(e.numero), date=e.date, acteur=e.acteur, role=e.role, action=e.action,
                               cible=e.cible, resultat=e.resultat)
        for e in lignes
    ]
    return schemas.PageAudit(elements=elements, total=total, page=page)
