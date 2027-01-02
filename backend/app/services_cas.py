"""Espace de l'expert : recherche, correction, validation et incohérences des cas."""

import re
from collections import defaultdict

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from . import horloge
from .audit import journaliser
from .dossier import rubriques_manquantes
from .erreurs import ErreurMetier, conflit, interdit, introuvable, refus_metier
from .modeles import Cas, Compte, Incoherence, VersionCas
from .schemas import CorrectionCas, DecisionCas, FiltreCas, SaisieIncoherence
from .sti.expert import est_jouable
from .texte import cle, normaliser, uniques

_RESUME = [
    getattr(Cas, c) for c in ("id", "code", "fictif", "statut", "specialite_id", "pathologie", "difficulte", "motif",
                              "champs_suspects", "rubriques_manquantes", "modifie_le")
]
_DETAIL = [*_RESUME, Cas.version, Cas.contenu, Cas.provenance, Cas.conduites_leurres, Cas.synonymes_diagnostic]
_HISTORIQUE = [getattr(VersionCas, c) for c in ("cas_id", "version", "date", "auteur", "action", "commentaire")]


# --- Lecture ---------------------------------------------------------------


def _visibles(compte: Compte) -> list:
    """L'administrateur voit tout, l'expert sa spécialité, l'apprenant aucun cas brut (contrôle du rôle)."""
    return [] if compte.role == "administrateur" else [Cas.specialite_id == compte.specialite_id]


def _conditions(compte: Compte, filtre: FiltreCas) -> list:
    egalites = [
        getattr(Cas, champ) == valeur
        for champ in ("specialite_id", "pathologie", "difficulte", "statut")
        if (valeur := getattr(filtre, champ)) is not None
    ]
    return _visibles(compte) + egalites


def _naturelle(texte: str) -> tuple:
    """Ordre alphabétique sans accents, où « 9 » précède « 10 »."""
    morceaux = re.split(r"(\d+)", normaliser(texte))
    return [int(m) if i % 2 else m for i, m in enumerate(morceaux)], texte.lower()


def _filtrer(bdd: Session, compte: Compte, filtre: FiltreCas, colonnes: list) -> list:
    lignes = bdd.execute(select(*colonnes).where(*_conditions(compte, filtre)).order_by(Cas.code)).all()
    if filtre.anonymise:
        lignes = [c for c in lignes if all(s["traite"] for s in c.champs_suspects)]
    if mots := normaliser(filtre.recherche or "").split():
        textes = [normaliser(f"{c.code} {c.pathologie} {c.motif}") for c in lignes]
        lignes = [c for c, texte in zip(lignes, textes, strict=True) if all(m in texte for m in mots)]

    def ordre(c):
        valeur = getattr(c, filtre.tri)
        return _naturelle(valeur) if isinstance(valeur, str) else valeur

    # Tri stable : à égalité, l'ordre des codes est conservé dans les deux sens.
    return sorted(lignes, key=ordre, reverse=filtre.ordre == "desc")


def _resume(cas) -> dict:
    vue = {c.key: getattr(cas, c.key) for c in _RESUME}
    return vue | {"champs_suspects_restants": sum(not s["traite"] for s in cas.champs_suspects)}


def _detail(cas, historique: list) -> dict:
    return _resume(cas) | {c.key: getattr(cas, c.key) for c in _DETAIL} | {"historique": historique}


def lister(bdd: Session, compte: Compte, filtre: FiltreCas) -> dict:
    lignes = _filtrer(bdd, compte, filtre, _RESUME)
    debut = (filtre.page - 1) * filtre.taille
    elements = [_resume(c) for c in lignes[debut : debut + filtre.taille]]
    return {"elements": elements, "total": len(lignes), "page": filtre.page}


def tout_lire(bdd: Session, compte: Compte, filtre: FiltreCas) -> list[dict]:
    """Cas complets pour l'export : mêmes filtres que la liste, sans pagination.

    Ni cas à l'anonymisation douteuse, ni extraits suspects : ils peuvent citer le texte d'origine.
    """
    filtre = filtre.model_copy(update={"anonymise": "oui"})
    historiques = defaultdict(list)
    requete = select(*_HISTORIQUE).join(Cas, Cas.id == VersionCas.cas_id).where(*_conditions(compte, filtre))
    for h in bdd.execute(requete.order_by(VersionCas.id)):
        historiques[h.cas_id].append(h)
    return [_detail(c, historiques[c.id]) | {"champs_suspects": []} for c in _filtrer(bdd, compte, filtre, _DETAIL)]


def trouver(bdd: Session, compte: Compte, cas_id: str) -> Cas:
    cas = bdd.get(Cas, cas_id)
    if not cas:
        raise introuvable("Cas")
    if compte.role != "administrateur" and cas.specialite_id != compte.specialite_id:
        raise interdit("Ce cas relève d'une autre spécialité.")
    return cas


def detailler(bdd: Session, cas: Cas) -> dict:
    requete = select(*_HISTORIQUE).where(VersionCas.cas_id == cas.id).order_by(VersionCas.id)
    return _detail(cas, bdd.execute(requete).all())


# --- Écriture --------------------------------------------------------------


def _perimee() -> ErreurMetier:
    return conflit("version_perimee", "Ce cas a été modifié entre-temps. Rechargez-le avant d'enregistrer.")


def _enregistrer(bdd: Session, compte: Compte, cas: Cas, action: str, commentaire: str | None, valeurs: dict) -> None:
    """Écrit seulement si le cas est encore tel qu'il a été lu, même si une autre requête écrit en même temps.

    Une décision ne change pas la version : le statut et la date de modification la révèlent.
    """
    date = horloge.maintenant()
    inchange = [c == getattr(cas, c.key) for c in (Cas.id, Cas.version, Cas.statut, Cas.modifie_le)]
    requete = update(Cas).where(*inchange).values(**valeurs, modifie_le=date)
    if bdd.execute(requete.execution_options(synchronize_session=False)).rowcount != 1:
        bdd.rollback()
        raise _perimee()
    bdd.refresh(cas)
    copie = cas.contenu if action == "correction" else None
    bdd.add(VersionCas(cas_id=cas.id, version=cas.version, date=date, auteur=compte.nom_affiche, action=action,
                       commentaire=commentaire, contenu=copie))
    journaliser(bdd, compte, action, cas.code)
    bdd.commit()


def _signer(anciennes: list[dict], nouvelles: list[dict], auteur: str) -> list[dict]:
    """L'auteur d'un ajout est fixé ici : il ne peut pas être déclaré par le client."""
    connues: dict[str, dict] = {}
    for a in anciennes:
        connues.setdefault(a["champ"], a)
    return [
        n if connues.get(n["champ"]) == n else {**n, "auteur": auteur if n["statut"] == "ajoute" else None}
        for n in nouvelles
    ]


def _refuser_communs(champ: str, valeurs: list[str], interdites: list[str], nature: str) -> None:
    cles = {cle(v) for v in interdites}
    if commun := next((v for v in valeurs if cle(v) in cles), None):
        raise refus_metier("saisie_invalide", f"{champ} : « {commun} » est aussi {nature} de ce cas.")


def corriger(bdd: Session, compte: Compte, cas: Cas, saisie: CorrectionCas) -> dict:
    if cas.version != saisie.version:
        raise _perimee()
    contenu = saisie.contenu.model_dump()
    leurres, synonymes = (
        ancienne if nouvelle is None else uniques(nouvelle)
        for nouvelle, ancienne in (
            (saisie.conduites_leurres, cas.conduites_leurres),
            (saisie.synonymes_diagnostic, cas.synonymes_diagnostic),
        )
    )
    # Contrôlé même si les listes sont inchangées : une nouvelle conduite peut rejoindre un ancien leurre.
    solution = contenu["solution"]
    _refuser_communs("conduites_leurres", leurres, solution["conduite_a_tenir"], "une conduite attendue")
    _refuser_communs("synonymes_diagnostic", synonymes, solution["differentiels"], "un diagnostic différentiel")
    traites = set(saisie.champs_suspects_traites)
    _enregistrer(bdd, compte, cas, "correction", saisie.commentaire, {
        "version": cas.version + 1,
        "statut": "a_verifier",
        "pathologie": saisie.pathologie,
        "difficulte": saisie.difficulte,
        "motif": contenu["motif"],
        "contenu": contenu,
        "provenance": _signer(cas.provenance, [p.model_dump() for p in saisie.provenance], compte.nom_affiche),
        "champs_suspects": [{**c, "traite": c["traite"] or c["id"] in traites} for c in cas.champs_suspects],
        "rubriques_manquantes": rubriques_manquantes(contenu),
        "conduites_leurres": leurres,
        "synonymes_diagnostic": synonymes,
    })
    return detailler(bdd, cas)


def _motif_de_refus(cas: Cas) -> str | None:
    if any(not c["traite"] for c in cas.champs_suspects):
        return "Traitez tous les champs suspects avant de valider ce cas."
    # L'explication et les sources, rédigées ensemble, restent côte à côte en fin de liste.
    manques = sorted(est_jouable(cas.contenu), key=lambda m: m in ("l'explication", "au moins une source"))
    return f"Pour valider ce cas, complétez : {', '.join(manques)}." if manques else None


def decider(bdd: Session, compte: Compte, cas: Cas, saisie: DecisionCas) -> dict:
    if cas.version != saisie.version:
        raise _perimee()
    action = "validation" if saisie.decision == "valide" else "rejet"
    if saisie.decision == "valide" and (refus := _motif_de_refus(cas)):
        journaliser(bdd, compte, action, cas.code, "refus")
        bdd.commit()
        raise refus_metier("validation_impossible", refus)
    _enregistrer(bdd, compte, cas, action, saisie.commentaire, {"statut": saisie.decision})
    return detailler(bdd, cas)


# --- Incohérences ----------------------------------------------------------


def _vue_incoherence(i: Incoherence, code: str) -> dict:
    """Le statut et les étapes se déduisent des dates, remplies par le canal COMPUCLINIC."""
    dates = (("signalee", i.signalee_le), ("transmise", i.transmise_le), ("traitee", i.traitee_le))
    etapes = [{"statut": statut, "date": date} for statut, date in dates if date]
    champs = {c: getattr(i, c) for c in ("id", "cas_id", "champ", "description", "auteur", "reponse")}
    return {**champs, "cas_code": code, "statut": etapes[-1]["statut"], "etapes": etapes}


def signaler(bdd: Session, compte: Compte, cas: Cas, saisie: SaisieIncoherence) -> dict:
    incoherence = Incoherence(cas_id=cas.id, champ=saisie.champ, description=saisie.description,
                              auteur=compte.nom_affiche, signalee_le=horloge.maintenant())
    bdd.add(incoherence)
    journaliser(bdd, compte, "retour", cas.code)
    bdd.commit()
    return _vue_incoherence(incoherence, cas.code)


def lister_incoherences(bdd: Session, compte: Compte) -> list[dict]:
    requete = select(Incoherence, Cas.code).join(Cas, Cas.id == Incoherence.cas_id).where(*_visibles(compte))
    return [_vue_incoherence(i, code) for i, code in bdd.execute(requete.order_by(Incoherence.signalee_le.desc()))]
