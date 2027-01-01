"""Cas factice partagé par les tests du STI, repris de factices.ts ; aucun patient réel."""

import json

from app.amorce import FICHIER
from app.sti.tuteur import TYPES_AIDE

CAS_LIVRES = json.loads(FICHIER.read_text(encoding="utf-8"))["cas"]
DIAGNOSTICS = ["Maladie thêta", "Syndrome zêta aigu"]
JUSTIFICATION = "Le trouble de la conscience et les examens orientent."
TOUT_JUSTE = {
    "diagnostic": "Syndrome zêta aigu",
    "differentiels": ["Maladie êta", "Maladie thêta"],
    "justification": JUSTIFICATION,
    "confiance": 3,
}
BONNES = ["Surveiller de près", "Traiter sans délai"]


def _symptome(nom: str, **champs) -> dict:
    vides = dict.fromkeys("localisation debut frequence duree evolution activite_declenchante degre".split())
    return {"nom": nom, **vides, **champs}


def _examen(id: str, nom: str, pertinence: str, resultat: str | None) -> dict:
    return {"id": id, "nom": nom, "resultat": resultat, "anatomie": None, "pertinence": pertinence}


def contenu_factice() -> dict:
    return {
        "motif": "Malaise depuis hier",
        "donnees_personnelles": {
            "age": "40-49 ans", "sexe": "Féminin", "etat_civil": None, "profession": "Enseignante",
            "nombre_enfants": "2", "groupe_sanguin": None,
        },
        "symptomes": [
            _symptome("Fièvre", localisation="générale", debut="il y a 2 jours", frequence="le soir",
                      evolution="stable", degre="modéré"),
            _symptome("Trouble de la conscience", debut="il y a 3 h", evolution="aggravation"),
        ],
        "antecedents_familiaux": "Mère diabétique",
        "antecedents_medicaux": {
            "allergies": [{"manifestation": "éruption", "declencheur": "Pénicilline"}],
            "maladies": [{"nom": "Asthme", "periode": "enfance", "observation": None, "traitement": None,
                          "traitement_duree": None, "traitement_posologie": None}],
            "chirurgies": [],
            "obstetricaux": {"nombre_grossesses": "2", "date": None},
        },
        "traitements_en_cours": [{"nom": "Paracétamol", "mode_transmission": "orale", "debut": "hier",
                                  "observation": None, "efficacite": "partielle"}],
        "mode_de_vie": {
            "qualite_eau": "Eau de forage",
            "moustiquaire": None,
            "animal_compagnie": "un chien",
            "voyages": [{"lieu": "Zone rurale", "frequence": None, "duree": "une semaine"}],
            "activites_physiques": [{"nom": "Marche", "frequence": "chaque jour"}],
            "addictions": [{"nom": "Tabac", "frequence": "5 par jour", "duree": None}],
        },
        "constantes": [
            {"nom": "Température", "valeur": "39", "unite": "°C"},
            {"nom": "Tension artérielle", "valeur": "110/70", "unite": "mmHg"},
        ],
        "examen_physique": [
            {"nom": "Abdomen", "resultat": "Souple"},
            {"nom": "Poumons", "resultat": None},
            {"nom": "Peau", "resultat": "Pas d'ictère"},
        ],
        "examens_complementaires": [
            _examen("source-a", "Dosage alpha", "indispensable", "Élevé"),
            _examen("source-b", "Imagerie bêta", "indispensable", "Anomalie"),
            _examen("source-c", "Mesure gamma", "pertinent", None),
            _examen("source-d", "Bilan delta", "inutile", None),
            _examen("source-e", "Recherche epsilon", "inutile", None),
        ],
        "solution": {
            "diagnostic": "Syndrome zêta aigu",
            "differentiels": ["Maladie êta (forme lente)", "Maladie thêta"],
            "indices_cles": [{"id": "indice-1", "libelle": "Indice secret iota",
                              "poids": [{"hypothese": "Syndrome zêta aigu", "valeur": 3},
                                        {"hypothese": "Maladie êta", "valeur": -2}]}],
            "signes_gravite": ["Trouble de la conscience", "Ictère"],
            "conduite_a_tenir": list(BONNES),
            "explication": "Explication confidentielle du cas.",
            "sources": [{"titre": "Référence confidentielle", "organisme": "Organisme", "annee": "2024",
                         "lien": "https://exemple.org/reference"}],
            "aides": ["Première piste", "Deuxième piste", "Troisième piste", "Le syndrome zêta aigu explique tout"],
        },
    }


def cas_factice(**modifications) -> dict:
    """Forme de cas_fige : ce que les règles du STI reçoivent."""
    contenu = modifications.pop("contenu", None) or contenu_factice()
    return {
        "id": "cas-1", "code": "TST-001", "fictif": True, "statut": "valide", "specialite_id": "infectiologie",
        "pathologie": "Pathologie kappa", "difficulte": 1, "contenu": contenu,
        "conduites_leurres": ["Attendre une semaine", "Ne rien faire"], "synonymes_diagnostic": ["Zêta aigu"],
        **modifications,
    }


def aides(nombre: int) -> list[dict]:
    return [{"niveau": i + 1, "type": t, "texte": t} for i, t in enumerate(TYPES_AIDE[:nombre])]
