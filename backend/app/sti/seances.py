"""Déroulement d'une séance, sans base de données.

`seance` est un dictionnaire : le cas figé sous la clé « cas », et l'état enregistré (voir creer_etat).
Les fonctions le modifient sur place ; app/routes/seances.py le lit et l'enregistre.
"""

import uuid

from ..erreurs import conflit, introuvable, refus_metier
from ..texte import cle, uniques
from .apprenant import COMPETENCES, mesurer, observer
from .expert import PENALITE_AIDE, calculer_bareme, classer, evaluer_hypotheses
from .interface import decouverte, lire_constantes, lire_examen_physique, repondre
from .masque import masquer_diagnostic
from .melange import identifiant_neutre, melanger
from .tuteur import aide_suggeree, aide_suivante, expliquer

_HYPOTHESES_MAX = 12


def creer_etat(id: str, choix: dict, specialite: str) -> dict:
    cas = choix["cas"]
    contenu = cas["contenu"]
    attendues = uniques(contenu["solution"]["conduite_a_tenir"])
    conduites = [
        {"id": identifiant_neutre(id, "c", c), "libelle": masquer_diagnostic(c, cas), "attendue": c in attendues}
        for c in uniques([*attendues, *cas["conduites_leurres"]])
    ]
    physiques = [("Constantes", None)] if contenu["constantes"] else []  # Rang None : les constantes.
    physiques += [(e["nom"], rang) for rang, e in enumerate(contenu["examen_physique"])]
    examens = melanger(id, contenu["examens_complementaires"], lambda e: f"{e['id']}-{e['nom']}",
                       lambda e: e["pertinence"] == "indispensable")
    return {
        "specialite": specialite,
        "raison": choix["raison"],
        "competence_ciblee": choix["competence"],
        "decouvertes": [],
        "messages": [],
        "examens_physiques": [{"id": identifiant_neutre(id, "p", f"{rang}-{nom}"), "nom": nom, "rang": rang,
                               "demande": False} for nom, rang in physiques],
        "examens": [{"id": identifiant_neutre(id, "e", e["id"]), "nom": e["nom"], "source_id": e["id"],
                     "demande": False} for e in examens],
        "conduites": melanger(id, conduites, lambda c: c["libelle"], lambda c: c["attendue"]),
        "hypotheses": [],
        "hypotheses_emises": [],  # Y compris celles retirées depuis.
        "erreurs_vues": [],
        "erreurs_depuis_aide": 0,
        "aides": [],
    }


def vue(seance: dict) -> dict:
    """Vue de l'apprenant, construite champ par champ : rien du cas complet n'y passe par inadvertance."""
    cas = seance["cas"]
    aides = seance["aides"]
    return {
        "id": seance["id"],
        "statut": seance["statut"],
        "cas": {
            "code": cas["code"],
            "fictif": cas["fictif"],
            "specialite": seance["specialite"],
            "difficulte": cas["difficulte"],
            "motif": masquer_diagnostic(cas["contenu"]["motif"], cas),
        },
        "raison_du_choix": seance["raison"],
        "commencee_le": seance["commencee_le"],
        "decouvertes": seance["decouvertes"],
        "messages": seance["messages"],
        "examens_physiques": [{c: e[c] for c in ("id", "nom", "demande")} for e in seance["examens_physiques"]],
        "examens": [{c: e[c] for c in ("id", "nom", "demande")} for e in seance["examens"]],
        "conduites_proposees": [{c: e[c] for c in ("id", "libelle")} for e in seance["conduites"]],
        "hypotheses": seance["hypotheses"],
        "aides": aides,
        "points_retires": len(aides) * PENALITE_AIDE,
        "aide_suggeree": seance["statut"] == "en_cours" and aide_suggeree(len(aides), seance["erreurs_depuis_aide"]),
    }


def exiger_ouverte(seance: dict) -> None:
    if seance["statut"] == "terminee":
        raise conflit("seance_terminee", "Cette séance est terminée. Consultez son bilan.")


def _decouvrir(seance: dict, nouvelles: list[dict]) -> None:
    for d in nouvelles:
        if all(d["id"] != x["id"] for x in seance["decouvertes"]):
            seance["decouvertes"].append(d)


def _noter_erreur(seance: dict, erreur: str) -> None:
    """Une même erreur n'est comptée qu'une fois, même répétée."""
    if erreur not in seance["erreurs_vues"]:
        seance["erreurs_vues"].append(erreur)
        seance["erreurs_depuis_aide"] += 1


def agir(seance: dict, type_: str, cible: str) -> None:
    exiger_ouverte(seance)
    {
        "examen_physique": _examiner,
        "examen": _demander_examen,
        "ajouter_hypothese": _ajouter_hypothese,
        "retirer_hypothese": _retirer_hypothese,
    }[type_](seance, cible)


def _examiner(seance: dict, cible: str) -> None:
    element = next((e for e in seance["examens_physiques"] if e["id"] == cible), None)
    if not element:
        raise introuvable("Élément d'examen physique")
    element["demande"] = True
    cas, rang = seance["cas"], element["rang"]
    _decouvrir(seance, lire_constantes(cas) if rang is None else [lire_examen_physique(cas, rang)])


def _demander_examen(seance: dict, cible: str) -> None:
    element = next((e for e in seance["examens"] if e["id"] == cible), None)
    if not element:
        raise introuvable("Examen")
    examens = seance["cas"]["contenu"]["examens_complementaires"]
    examen = next(e for e in examens if e["id"] == element["source_id"])
    element["demande"] = True
    _decouvrir(seance, [decouverte(cible, "examens_complementaires", examen["nom"], examen["resultat"])])
    if examen["pertinence"] == "inutile":
        _noter_erreur(seance, f"examen:{examen['id']}")


def _ajouter_hypothese(seance: dict, nom: str) -> None:
    if any(cle(h) == cle(nom) for h in seance["hypotheses"]):
        return
    if len(seance["hypotheses"]) >= _HYPOTHESES_MAX:
        raise conflit("trop_d_hypotheses", "Douze hypothèses au maximum : retirez-en une.")
    seance["hypotheses"].append(nom)
    seance["hypotheses_emises"] = uniques([*seance["hypotheses_emises"], nom])
    if classer(nom, seance["cas"]) == "faux":
        _noter_erreur(seance, f"hypothese:{cle(nom)}")


def _retirer_hypothese(seance: dict, nom: str) -> None:
    seance["hypotheses"] = [h for h in seance["hypotheses"] if cle(h) != cle(nom)]


def dialoguer(seance: dict, texte: str, diagnostics: list[str]) -> None:
    exiger_ouverte(seance)
    reponse = repondre(seance["cas"], texte, diagnostics)
    seance["messages"] += [
        {"id": str(uuid.uuid4()), "auteur": "apprenant", "texte": texte, "disponible": True},
        {"id": str(uuid.uuid4()), **reponse["message"]},
    ]
    _decouvrir(seance, reponse["decouvertes"])
    for e in seance["examens_physiques"]:
        if reponse["constantes"] if e["rang"] is None else e["rang"] in reponse["examens_physiques"]:
            e["demande"] = True


def aider(seance: dict) -> None:
    exiger_ouverte(seance)
    demandes = any(e["demande"] for e in seance["examens"] + seance["examens_physiques"])
    if not (seance["messages"] or seance["hypotheses_emises"] or demandes):
        raise conflit("aide_trop_tot", "Posez une question, demandez un examen ou proposez une hypothèse avant de "
                                       "demander une aide.")
    aide = aide_suivante(len(seance["aides"]), seance["cas"]["contenu"]["solution"]["aides"])
    if not aide:
        raise conflit("aides_epuisees", "Les quatre aides de ce cas ont déjà été données.")
    seance["aides"].append(aide)
    seance["erreurs_depuis_aide"] = 0


def conclure(seance: dict, reponse: dict, observations: list[dict]) -> tuple[dict, list[dict]]:
    """Rend le bilan et les nouvelles observations. `observations` : celles déjà faites sur cet apprenant."""
    exiger_ouverte(seance)
    if not {c["id"] for c in seance["conduites"]}.issuperset(reponse["conduites"]):
        raise refus_metier("conduite_inconnue", "Une conduite choisie ne fait pas partie de la liste.")
    cas = seance["cas"]
    reference = cas["contenu"]["solution"]
    resultat = calculer_bareme(seance, reponse)
    proposees = [*seance["hypotheses_emises"], reponse["diagnostic"], *reponse["differentiels"]]
    analyse = evaluer_hypotheses(cas, proposees)
    nouvelles = [{**o, "pathologie": cas["pathologie"]} for o in observer(seance, resultat["bareme"])]
    seance["statut"] = "terminee"
    bilan = {
        "seance_id": seance["id"],
        "cas_code": cas["code"],
        "fictif": cas["fictif"],
        "motif": cas["contenu"]["motif"],
        **resultat,
        "bareme": expliquer(resultat["bareme"], analyse, reference["diagnostic"], reponse),
        "aides_utilisees": len(seance["aides"]),
        "reponse": reponse,
        "conduites_proposees": seance["conduites"],
        "reference": reference,
        "maitrises": [{"competence": c, "avant": mesurer(observations, c)["maitrise"],
                       "apres": mesurer(observations + nouvelles, c)["maitrise"]} for c in COMPETENCES],
        "analyse": analyse,
    }
    return bilan, nouvelles


def progression(en_cours: dict | None, terminees: list[dict], observations: list[dict], choix: dict | None,
                specialites: dict[str, str]) -> dict:
    """`terminees` : séances avec leur bilan, dans l'ordre du temps. `choix` : rendu par tuteur.choisir_cas."""
    # Une séance ouverte sera reprise : c'est donc elle qui est recommandée.
    if en_cours:
        choix = {"cas": en_cours["cas"], "competence": en_cours["competence_ciblee"], "raison": en_cours["raison"]}
    erreurs: dict[str, int] = {}
    for e in (e for s in terminees for e in s["bilan"]["erreurs"]):
        erreurs[e["type"]] = erreurs.get(e["type"], 0) + 1
    return {
        "recommandation": choix and {
            "specialite": specialites.get(choix["cas"]["specialite_id"], choix["cas"]["specialite_id"]),
            "motif": masquer_diagnostic(choix["cas"]["contenu"]["motif"], choix["cas"]),
            "difficulte": choix["cas"]["difficulte"],
            "competence_ciblee": choix["competence"],
            "raison": choix["raison"],
        },
        "seance_en_cours": en_cours and en_cours["id"],
        "competences": [{"competence": c, **mesurer(observations, c)} for c in COMPETENCES],
        "maitrises": [{"competence": c, "pathologie": p, **mesurer(observations, c, p)}
                      for p in dict.fromkeys(o["pathologie"] for o in observations) for c in COMPETENCES],
        "erreurs": sorted(({"type": t, "nombre": n} for t, n in erreurs.items()), key=lambda e: -e["nombre"]),
        "historique": [{
            "seance_id": s["id"],
            "cas_code": s["cas"]["code"],
            "specialite": s["specialite"],
            "pathologie": s["cas"]["pathologie"],
            "difficulte": s["cas"]["difficulte"],
            "score": s["bilan"]["score"],
            "terminee_le": s["terminee_le"],
        } for s in reversed(terminees)],
    }
