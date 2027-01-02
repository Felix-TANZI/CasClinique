"""Fausse base COMPUCLINIC : python -m agent.fausse_base fausse_compuclinic.db

TOUT EST INVENTÉ : schéma, personnes, numéros, adresses et consultations. Ce schéma n'est pas celui du vrai COMPUCLINIC,
auquel nous n'avons pas accès. Les textes contiennent volontairement des identifiants, pour démontrer l'anonymisation.
Diagnostic, conduite à tenir et sources sont absents : l'expert les ajoute.
"""

import json
import sqlite3
import sys
from contextlib import closing
from pathlib import Path

SCHEMA = """
CREATE TABLE a_propos (texte TEXT NOT NULL);
INSERT INTO a_propos VALUES ('BASE FICTIVE : personnes et consultations inventées pour la démonstration.');
CREATE TABLE patients (
  id INTEGER PRIMARY KEY, nom TEXT, prenom TEXT, date_naissance TEXT, sexe TEXT, telephone TEXT, email TEXT,
  adresse TEXT, ville TEXT, numero_dossier TEXT, numero_assurance TEXT, personne_contact TEXT,
  etat_civil TEXT, profession TEXT, nombre_enfants INTEGER, groupe_sanguin TEXT
);
-- Les rubriques composées sont en JSON ; NULL signifie « non renseigné ».
CREATE TABLE consultations (
  id TEXT PRIMARY KEY, patient_id INTEGER NOT NULL REFERENCES patients(id), date TEXT NOT NULL, specialite TEXT,
  medecin TEXT, motif TEXT, symptomes TEXT, antecedents_familiaux TEXT, antecedents_medicaux TEXT,
  traitements_en_cours TEXT, mode_de_vie TEXT, constantes TEXT, examen_physique TEXT, examens_complementaires TEXT
);
CREATE TABLE retours_casclinique (
  id TEXT PRIMARY KEY, empreinte TEXT, cas_code TEXT, champ TEXT, description TEXT, recu_le TEXT, reponse TEXT
);
"""

_PATIENTS = [
    # nom, prénom, naissance, sexe, téléphone, e-mail, adresse, ville, dossier, assurance, contact,
    # état civil, profession, enfants, groupe sanguin
    ("Ngonofic", "Alice Mireille", "1991-04-12", "F", "+237 699 00 00 01", "alice.ngonofic@exemple.invalid",
     "Rue 1.234, quartier Fictibassa", "Douala", "CMP-2026-00101", "ASF-900101", "Bertrand Ngonofic",
     "Mariée", "Commerçante", 2, "O+"),
    ("Mbarfictif", "Jean-Paul", "1978-11-02", "M", "699 00 00 02", "jp.mbarfictif@exemple.invalid",
     "Carrefour Fictivélo", "Yaoundé", "CMP-2026-00102", "ASF-900102", "Solange Mbarfictif",
     "Marié", "Dompteur de fauves", 7, "A+"),
    ("N'Doufic", "Étienne", "2009-06-21", "M", "677000003", None, "Quartier Imaginville", "Garoua",
     "CMP-2026-00103", None, "Rachel N'Doufic", "Célibataire", "Élève", 0, None),
    ("Tchoufictal", "Clémence", "1960-01-30", "F", "6 55 00 00 04", "clemence.t@exemple.invalid",
     "Derrière le marché Fictalou", "Bafoussam", "CMP-2026-00104", "ASF-900104", "Hervé Tchoufictal",
     "Veuve", "Retraitée de l'enseignement", 5, "B+"),
    ("Essofictou", "Rodrigue", "1985-08-17", "M", "222 00 00 05", None, "Quartier Fictilong", "Kribi",
     "CMP-2026-00105", "ASF-900105", None, "Célibataire", "Chauffeur", 1, None),
    ("Abenafic", "Joséphine", "1953-12-05", "F", "699.00.00.06", None, "Village Fictimba", "Ebolowa",
     "CMP-2026-00106", None, "Luc Abenafic", "Mariée", "Cultivatrice", 6, "O-"),
    ("Kamfictem", "Blaise", "1970-03-09", "M", "699-00-00-07", "b.kamfictem@exemple.invalid", "Avenue Fictive",
     "Dschang", "CMP-2026-00107", "ASF-900107", "Odile Kamfictem", "Divorcé", "Fonctionnaire", 3, "AB+"),
    ("Foufictso", "Prudence", "2022-02-14", "F", "+237677000008", None, "Quartier Fictinord", "Maroua",
     "CMP-2026-00108", None, "Mariette Foufictso", None, None, None, None),
]


def _s(nom, debut=None, **autres):
    return {"nom": nom, "debut": debut, **autres}


def _c(nom, valeur, unite=None):
    return {"nom": nom, "valeur": valeur, "unite": unite}


# (identifiant, patient, date, spécialité, médecin, rubriques renseignées)
_CONSULTATIONS = [
    ("CONS-FIC-0001", 1, "2026-03-10", "Infectiologie", "Dr Honoré Bilofictoa", {
        "motif": "Mme NGONOFIC Alice, fièvre à 38,5 °C et toux depuis 5 jours, adressée par le Dr Bilofictoa. "
                 "Joignable au 699 00 00 01 ou alice.ngonofic@exemple.invalid",
        "symptomes": [_s("Fièvre", "2026-03-05", evolution="Fluctuante", degre="Modérée"),
                      _s("Toux", "il y a 5 jours", frequence="Surtout la nuit")],
        "antecedents_familiaux": "Mère hypertendue",
        "antecedents_medicaux": {"allergies": [{"manifestation": "Éruption cutanée", "declencheur": "Pénicilline"}],
                                 "maladies": [], "chirurgies": [{"nom": "Appendicectomie", "date": "2015-06-20"}],
                                 "obstetricaux": {"nombre_grossesses": 2, "date": "2019"}},
        "traitements_en_cours": [_s("Paracétamol", "2026-03-06", mode_transmission="Orale", efficacite="Partielle")],
        "mode_de_vie": {"qualite_eau": "Eau du robinet", "moustiquaire": "Utilisée irrégulièrement",
                        "voyages": [{"lieu": "Kribi", "frequence": "Une fois", "duree": "3 jours"}]},
        "constantes": [_c("Température", "38,5", "°C"), _c("Tension artérielle", "120/80", "mmHg"),
                       _c("Fréquence cardiaque", "96", "/min")],
        "examen_physique": [{"nom": "Auscultation pulmonaire", "resultat": "Quelques râles"}],
        "examens_complementaires": [{"nom": "Radiographie", "resultat": None, "anatomie": "Thorax"}],
    }),
    # Combinaison identifiante : métier rare, voyages, famille nombreuse.
    ("CONS-FIC-0002", 2, "2026-03-11", "Infectiologie", "Dr Honoré Bilofictoa", {
        "motif": "Fièvre et frissons au retour d'un voyage à Bertoua le 02/03/2026, dossier CMP-2026-00102",
        "symptomes": [_s("Fièvre", "il y a 4 jours", evolution="Mbarfictif dit que cela augmente le soir"),
                      _s("Frissons", "2026-03-08")],
        "mode_de_vie": {"moustiquaire": "Non utilisée", "voyages": [
            {"lieu": "Bertoua", "frequence": "Une fois", "duree": "2 semaines"}, {"lieu": "Gabon", "duree": "1 mois"}]},
        "constantes": [_c("Température", "39,1", "°C"), _c("Tension artérielle", "110/70", "mmHg")],
        "examen_physique": [{"nom": "Conjonctives", "resultat": "Légèrement pâles"}],
    }),
    # Incomplète : aucune constante.
    ("CONS-FIC-0003", 3, "2026-03-12", "Infectiologie", "Dr Viviane Atafictana", {
        "motif": "Etienne, élève, douleurs abdominales et fièvre depuis une semaine. Sa mère Rachel : 677000003",
        "symptomes": [_s("Douleur abdominale", "il y a 7 jours", localisation="Diffuse"), _s("Fièvre", "2026-03-05")],
        "mode_de_vie": {"qualite_eau": "Eau de puits"},
    }),
    ("CONS-FIC-0004", 4, "2026-03-13", "Cardiologie", "Pr Armand Zofictou", {
        "motif": "Essoufflement à l'effort depuis 2 mois, suivie par le Pr Zofictou à l'hôpital Fictilaquin",
        "symptomes": [_s("Essoufflement", "2026-01-13", activite_declenchante="Montée des escaliers"),
                      _s("Œdème des jambes", "il y a 3 semaines", localisation="Chevilles")],
        "antecedents_medicaux": {"maladies": [{"nom": "Hypertension artérielle", "periode": "Depuis 2012",
                                               "observation": "Suivi irrégulier à BAFOUSSAM"}]},
        "constantes": [_c("Tension artérielle", "150/90", "mmHg"), _c("Fréquence cardiaque", "88", "/min"),
                       _c("Poids", "72", "kg")],
        "examen_physique": [{"nom": "Jambes", "resultat": "Œdèmes des deux côtés"}],
        "examens_complementaires": [{"nom": "ECG", "resultat": None, "anatomie": "Cœur"}],
    }),
    ("CONS-FIC-0005", 5, "2026-03-16", "Cardiologie", "Pr Armand Zofictou", {
        "motif": "Palpitations par crises, accompagné de son ami Gontran",
        "symptomes": [_s("Palpitations", "il y a 2 semaines", duree="10 minutes", frequence="Trois fois par semaine")],
        "mode_de_vie": {"activites_physiques": [{"nom": "Football", "frequence": "Une fois par semaine"}],
                        "addictions": [{"nom": "Café", "frequence": "Quatre tasses par jour", "duree": "5 ans"}]},
        "constantes": [_c("Fréquence cardiaque", "92", "/min"), _c("Tension artérielle", "125/80", "mmHg")],
    }),
    # Très incomplète : ni constantes, ni examen, ni mode de vie.
    ("CONS-FIC-0006", 6, "2026-03-17", "Cardiologie", "Dr Viviane Atafictana", {
        "motif": "Douleur dans la poitrine depuis hier. ABENAFIC Josephine habite le village Fictimba, BP 4521 Ebolowa",
        "symptomes": [_s("Douleur thoracique", "2026-03-16")],
    }),
    ("CONS-FIC-0007", 7, "2026-03-18", "Cardiologie", "Pr Armand Zofictou", {
        "motif": "Contrôle de la tension, maux de tête le matin",
        "symptomes": [_s("Maux de tête", "il y a 1 mois", localisation="Nuque")],
        "antecedents_familiaux": "Père hypertendu, suivi par le docteur Fictobert à Dschang",
        "traitements_en_cours": [{"nom": "Amlodipine", "debut": "2024-02-01",
                                  "observation": "Ordonnance du 12 février 2026, assurance ASF-900107"}],
        "constantes": [_c("Tension artérielle", "160/95", "mmHg")],
        "examen_physique": [{"nom": "Auscultation cardiaque", "resultat": "Bruits réguliers"}],
    }),
    ("CONS-FIC-0008", 8, "2026-03-19", "Infectiologie", "Dr Viviane Atafictana", {
        "motif": "Diarrhée et vomissements depuis 2 jours",
        "symptomes": [_s("Diarrhée", "il y a 2 jours", frequence="5 selles par jour"),
                      _s("Vomissements", "2026-03-18")],
        "constantes": [_c("Température", "37,9", "°C"), _c("Poids", "14,2", "kg")],
        "examen_physique": [{"nom": "Pli cutané", "resultat": None}],
    }),
    # Même patiente que la première, autre consultation : ce n'est pas un doublon.
    ("CONS-FIC-0009", 1, "2026-04-02", "Infectiologie", "Dr Honoré Bilofictoa", {
        "motif": "Brûlures en urinant depuis 3 jours",
        "symptomes": [_s("Brûlures urinaires", "2026-03-30"), _s("Fièvre", None)],
        "constantes": [_c("Température", "37,6", "°C")],
    }),
    # Spécialité non déclarée dans l'application : refusée et signalée dans l'extraction.
    ("CONS-FIC-0010", 5, "2026-04-03", "Dermatologie", "Dr Viviane Atafictana", {
        "motif": "Démangeaisons des avant-bras depuis 10 jours",
        "symptomes": [_s("Démangeaisons", "il y a 10 jours", localisation="Avant-bras")],
    }),
]
_RUBRIQUES = ("motif symptomes antecedents_familiaux antecedents_medicaux traitements_en_cours mode_de_vie constantes "
              "examen_physique examens_complementaires").split()


def creer(chemin: Path, *, remplacer: bool = False) -> Path:
    if chemin.exists():
        if not remplacer:
            raise FileExistsError(f"{chemin} existe déjà : ajoutez --remplacer pour repartir de zéro.")
        chemin.unlink()
    with closing(sqlite3.connect(chemin)) as base, base:
        base.executescript(SCHEMA)
        for numero, patient in enumerate(_PATIENTS, 1):
            base.execute(f"INSERT INTO patients VALUES ({','.join('?' * 16)})", (numero, *patient))
        for *entete, rubriques in _CONSULTATIONS:
            valeurs = [v if v is None or isinstance(v, str) else json.dumps(v, ensure_ascii=False)
                       for v in map(rubriques.get, _RUBRIQUES)]
            base.execute(f"INSERT INTO consultations VALUES ({','.join('?' * 14)})", (*entete, *valeurs))
    return chemin


if __name__ == "__main__":
    arguments = [a for a in sys.argv[1:] if a != "--remplacer"]
    try:
        cree = creer(Path(arguments[0] if arguments else "fausse_compuclinic.db"), remplacer="--remplacer" in sys.argv)
    except FileExistsError as e:
        raise SystemExit(str(e)) from None
    print(f"Fausse base créée ({len(_CONSULTATIONS)} consultations inventées) : {cree}")
