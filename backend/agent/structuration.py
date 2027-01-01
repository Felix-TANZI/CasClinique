"""Range une consultation au format standard (schemas.ContenuCas). Une information absente reste vide."""

from .lecture import Consultation

_SYMPTOME = ("localisation", "debut", "frequence", "duree", "evolution", "activite_declenchante", "degre")
_MALADIE = ("periode", "observation", "traitement", "traitement_duree", "traitement_posologie")
_TRAITEMENT = ("mode_transmission", "debut", "observation", "efficacite")
_SEXES = {"m": "Masculin", "masculin": "Masculin", "f": "Féminin", "féminin": "Féminin", "feminin": "Féminin"}
SANS_NOM = "Non précisé"  # Le format exige un nom : on dit qu'il manque, on ne le devine pas.


def _texte(valeur) -> str | None:
    return None if valeur is None else str(valeur).strip() or None


def _objet(brut: dict, *champs: str) -> dict:
    return {c: _texte(brut.get(c)) for c in champs}


def _liste(bruts: list | None, *champs: str, cle: str = "nom") -> list[dict]:
    return [{cle: _texte(b.get(cle)) or SANS_NOM, **_objet(b, *champs)} for b in bruts or []]


def structurer(consultation: Consultation) -> dict:
    """Le résultat contient encore des identifiants : il doit passer par `anonymiser` avant tout envoi."""
    r = consultation.rubriques
    motif = _texte(r.get("motif"))
    if not motif:
        raise ValueError("motif absent")
    personne, medicaux, vie = (r.get(c) or {} for c in ("donnees_personnelles", "antecedents_medicaux", "mode_de_vie"))
    obstetricaux = medicaux.get("obstetricaux")
    return {
        "motif": motif,
        "donnees_personnelles": {
            "age": None,  # La tranche d'âge est calculée par l'anonymisation : l'âge exact n'entre jamais ici.
            "sexe": _SEXES.get(str(personne.get("sexe") or "").strip().lower()),
            **_objet(personne, "etat_civil", "profession", "nombre_enfants", "groupe_sanguin"),
        },
        "symptomes": _liste(r.get("symptomes"), *_SYMPTOME),
        "antecedents_familiaux": _texte(r.get("antecedents_familiaux")),
        "antecedents_medicaux": {
            "allergies": [_objet(a, "manifestation", "declencheur") for a in medicaux.get("allergies") or []],
            "maladies": _liste(medicaux.get("maladies"), *_MALADIE),
            "chirurgies": _liste(medicaux.get("chirurgies"), "date"),
            "obstetricaux": _objet(obstetricaux, "nombre_grossesses", "date") if obstetricaux else None,
        },
        "traitements_en_cours": _liste(r.get("traitements_en_cours"), *_TRAITEMENT),
        "mode_de_vie": {
            **_objet(vie, "qualite_eau", "moustiquaire", "animal_compagnie"),
            "voyages": _liste(vie.get("voyages"), "frequence", "duree", cle="lieu"),
            "activites_physiques": _liste(vie.get("activites_physiques"), "frequence"),
            "addictions": _liste(vie.get("addictions"), "frequence", "duree"),
        },
        "constantes": [{**c, "valeur": c["valeur"] or SANS_NOM}
                       for c in _liste(r.get("constantes"), "valeur", "unite")],
        "examen_physique": _liste(r.get("examen_physique"), "resultat"),
        "examens_complementaires": [
            # Le format exige une pertinence : « pertinent » est provisoire et signalé à l'expert par l'anonymisation.
            {"id": f"examen-{n}", **e, "pertinence": "pertinent"}
            for n, e in enumerate(_liste(r.get("examens_complementaires"), "resultat", "anatomie"), 1)
        ],
        "solution": {
            "diagnostic": "", "differentiels": [], "indices_cles": [], "signes_gravite": [], "conduite_a_tenir": [],
            "explication": "", "sources": [], "aides": ["", "", "", ""],
        },
    }
