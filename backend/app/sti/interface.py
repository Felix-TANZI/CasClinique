"""Module interface : dialogue en langage naturel avec le patient simulé.

La question est rattachée à un thème du lexique, puis la réponse est lue dans le contenu du cas. Rien n'est
inventé : une information absente du dossier donne « Non disponible ».
"""

import re
from dataclasses import dataclass, field
from typing import NamedTuple

from ..texte import NON_DISPONIBLE, mots_communs, normaliser
from .lexique import CONSTANTES, DOMAINES, MALADIES_CONNUES, SYMPTOMES_CONNUS, demande_diagnostic, enrichir


@dataclass
class Fragment:
    """Morceau de réponse et ce qu'il fait découvrir."""

    texte: str
    decouvertes: list[dict] = field(default_factory=list)
    auteur: str = "patient"
    rangs: list[int] = field(default_factory=list)  # Éléments de l'examen physique lus.
    constantes: bool = False  # Vrai si des constantes ont été lues.

    @property
    def connu(self) -> bool:
        return not self.texte.startswith(NON_DISPONIBLE)


class Champ(NamedTuple):
    cle: str
    libelle: str
    motif: re.Pattern[str]


def _champs(*definitions: tuple[str, str, str]) -> list[Champ]:
    return [Champ(cle, libelle, re.compile(motif)) for cle, libelle, motif in definitions]


_CHAMPS_SYMPTOME = _champs(
    ("localisation", "localisation",
     r"\b(ou (avez vous|a t|est|se|ressent|exactement|ca|cela)|localis|quel endroit|irradi|quelle partie|situe)"),
    ("debut", "début", r"\b(depuis (quand|combien)|quand (est ce|ont|a|avez|cela|ca)|debut|commence|apparu)"),
    ("frequence", "fréquence",
     r"\b(frequence|combien de fois|souvent|regulier|continue?s?\b|permanent|par acces|intermittent)"),
    ("duree", "durée", r"\b(combien de temps|duree?s?\b|durent)"),
    ("evolution", "évolution",
     r"\b(evolu|aggrav|amelior|empir|mieux\b|pire\b|change|soulag|calme|repos\b)"),
    ("activite_declenchante", "facteur déclenchant",
     r"\b(declench|effort|en faisant|provoqu|circonstance|quand vous|repos\b|repas\b|quelle activite)"),
    ("degre", "intensité", r"\b(intens|degre|sever|echelle|sur 10|forte?s?\b|supportable|grave\b)"),
)
_CHAMPS_DUREE = _champs(
    ("frequence", "fréquence", r"\b(frequence|combien|souvent)"),
    ("duree", "durée", r"\b(combien de temps|duree|depuis)"),
)
_CHAMPS_MALADIE = _champs(
    ("periode", "période", r"\b(quand|periode|depuis)"),
    ("observation", "observation", r"\bobservation"),
    ("traitement", "traitement", r"\btraitee?s?\b"),
    ("traitement_duree", "durée du traitement", r"\bduree du traitement"),
    ("traitement_posologie", "posologie", r"\bposologie"),
)
_CHAMPS_TRAITEMENT = _champs(
    ("mode_transmission", "voie", r"\b(voie|mode|comment (le |les )?prenez)"),
    ("debut", "début", r"\b(depuis|quand|debut|commence)"),
    ("observation", "observation", r"\bobservation"),
    ("efficacite", "efficacité", r"\b(efficac|soulag|marche|aide)"),
)
_CHAMPS_ALLERGIE = _champs(("manifestation", "manifestation", r"\b(manifest|reaction)"))
_CHAMPS_CHIRURGIE = _champs(("date", "date", r"\b(quand|date)"))


# --- Briques communes ------------------------------------------------------


def _majuscule(texte: str) -> str:
    return texte[:1].upper() + texte[1:]


def _phrase(texte: str) -> str:
    return texte if texte.endswith((".", "!", "?")) else f"{texte}."


def decouverte(id: str, rubrique: str, libelle: str, valeur: str | None) -> dict:
    """Seul endroit où naît une découverte : une valeur absente ou blanche y devient « Non disponible »."""
    disponible = bool(valeur and valeur.strip())
    return {"id": id, "rubrique": rubrique, "libelle": libelle, "valeur": valeur if disponible else NON_DISPONIBLE,
            "disponible": disponible}


def _absente(rubrique: str, libelle: str, id: str | None = None) -> Fragment:
    id = id or f"{rubrique}-{normaliser(libelle).replace(' ', '-')}"
    return Fragment(f"{NON_DISPONIBLE} : {libelle.lower()}, information absente du dossier.",
                    [decouverte(id, rubrique, libelle, None)])


def _simple(rubrique: str, champ: str, libelle: str, valeur: str | None, debut: str | None = None) -> Fragment:
    id = f"{rubrique}-{champ}"
    if not (valeur and valeur.strip()):
        return _absente(rubrique, libelle, id)
    return Fragment(_phrase((debut or f"{libelle} : ") + valeur), [decouverte(id, rubrique, libelle, valeur)])


def _liste(q: str, rubrique: str, cle: str, libelle: str, elements: list[dict], champs: list[Champ]) -> list[Fragment]:
    """Restitue une liste ; un détail demandé et vide partout est signalé absent."""
    prefixe = f"{rubrique}-{cle}"
    if not elements:
        return [_absente(rubrique, libelle, prefixe)]
    lignes = []
    for i, element in enumerate(elements):
        details = [element[c.cle] if c.cle == "observation" else f"{c.libelle} : {element[c.cle]}"
                   for c in champs if element[c.cle]]
        valeur = element["nom"] + (f" ({' ; '.join(details)})" if details else "")
        lignes.append(decouverte(f"{prefixe}-{i}", rubrique, libelle, valeur))
    manques = [_absente(rubrique, f"{libelle}, {c.libelle}", f"{prefixe}-{c.cle}") for c in champs
               if c.motif.search(q) and not any(e[c.cle] for e in elements)]
    return [Fragment(_phrase(f"{libelle} : {' ; '.join(d['valeur'] for d in lignes)}"), lignes), *manques]


# --- Constantes et examen physique -----------------------------------------


def lire_constantes(cas: dict, filtre: re.Pattern[str] | None = None) -> list[dict]:
    return [
        decouverte(f"constantes-{i}", "constantes", c["nom"], " ".join(filter(None, (c["valeur"], c["unite"]))))
        for i, c in enumerate(cas["contenu"]["constantes"])
        if filtre is None or filtre.search(normaliser(c["nom"]))
    ]


def lire_examen_physique(cas: dict, rang: int) -> dict:
    element = cas["contenu"]["examen_physique"][rang]
    return decouverte(f"examen_physique-{rang}", "examen_physique", element["nom"], element["resultat"])


def _constantes_demandees(cas: dict, q: str) -> list[tuple[re.Pattern[str], str]]:
    relevees = [normaliser(c["nom"]) for c in cas["contenu"]["constantes"]]
    return [(nom, libelle) for question, nom, libelle, facultative in CONSTANTES
            if question.search(q) and (not facultative or any(nom.search(r) for r in relevees))]


def _constantes(cas: dict, q: str) -> list[Fragment]:
    precises = _constantes_demandees(cas, q)
    if not precises:
        toutes = lire_constantes(cas)
        if not toutes:
            return [_absente("constantes", "Constantes", "constantes")]
        texte = "Constantes : " + " ; ".join(f"{d['libelle']} {d['valeur']}" for d in toutes)
        return [Fragment(_phrase(texte), toutes, "tuteur", constantes=True)]
    sortie = []
    for nom, libelle in precises:
        lues = lire_constantes(cas, nom)
        texte = _phrase(" ; ".join(f"{d['libelle']} : {d['valeur']}" for d in lues))
        sortie.append(Fragment(texte, lues, "tuteur", constantes=True) if lues else _absente("constantes", libelle))
    return sortie


def _examens_nommes(cas: dict, question: str) -> list[Fragment]:
    sortie = []
    for rang, element in enumerate(cas["contenu"]["examen_physique"]):
        if not mots_communs(question, element["nom"]):
            continue
        d = lire_examen_physique(cas, rang)
        texte = (f"{d['libelle']} : {d['valeur']}" if d["disponible"]
                 else f"{NON_DISPONIBLE} : {d['libelle'].lower()}, résultat absent du dossier")
        sortie.append(Fragment(_phrase(texte), [d], "tuteur", rangs=[rang]))
    return sortie


def _examen_physique(cas: dict, enrichie: str) -> list[Fragment]:
    if nommes := _examens_nommes(cas, enrichie):
        return nommes
    if not cas["contenu"]["examen_physique"]:
        return [_absente("examen_physique", "Examen physique", "examen_physique")]
    return [Fragment("Précisez la partie du corps à examiner, ou choisissez-la dans la liste de l'examen physique.",
                     auteur="tuteur")]


# --- Interrogatoire --------------------------------------------------------


def _identite(cas: dict, domaines: set[str]) -> list[Fragment]:
    p = cas["contenu"]["donnees_personnelles"]
    champs = [
        ("age", "age", "Âge", p["age"]),
        ("sexe", "sexe", "Sexe", p["sexe"]),
        ("etat_civil", "etat-civil", "État civil", p["etat_civil"]),
        ("profession", "profession", "Profession", p["profession"]),
        ("enfants", "enfants", "Nombre d'enfants", p["nombre_enfants"]),
        ("groupe_sanguin", "groupe-sanguin", "Groupe sanguin", p["groupe_sanguin"]),
    ]
    if precis := [_simple("donnees_personnelles", *c) for d, *c in champs if d in domaines]:
        return precis
    if "identite" not in domaines:
        return []
    connus = [_simple("donnees_personnelles", *c) for _, *c in champs if c[-1]]
    return connus or [_absente("donnees_personnelles", "Données personnelles")]


def _vie(cas: dict, q: str, domaines: set[str]) -> list[Fragment]:
    m = cas["contenu"]["mode_de_vie"]
    # Demander l'alcool ne doit pas faire répondre sur le tabac.
    substances = {nom: motif for nom, motif in (("Alcool", r"\balcool"), ("Tabac", r"\b(tabac|fum|cigar)"))
                  if re.search(motif, q)}
    consommees = [a for a in m["addictions"]
                  if not substances or any(re.search(s, normaliser(a["nom"])) for s in substances.values())]
    nom_substance = next(iter(substances)) if len(substances) == 1 else "Tabac, alcool, autres"
    cle_substance = f"addictions-{'alcool' if nom_substance == 'Alcool' else 'tabac'}"

    def liste(cle: str, libelle: str, elements: list[dict], champs: list[Champ]) -> list[Fragment]:
        return _liste(q, "mode_de_vie", cle, libelle, elements, champs)

    themes = {
        "eau": [_simple("mode_de_vie", "eau", "Eau de boisson", m["qualite_eau"])],
        "moustiquaire": [_simple("mode_de_vie", "moustiquaire", "Moustiquaire", m["moustiquaire"])],
        "animal": [_simple("mode_de_vie", "animal", "Animal de compagnie", m["animal_compagnie"])],
        "voyages": liste("voyages", "Voyages", [{**v, "nom": v["lieu"]} for v in m["voyages"]], _CHAMPS_DUREE),
        "sport": liste("activites", "Activité physique", m["activites_physiques"], _CHAMPS_DUREE[:1]),
        "addictions": liste(cle_substance, nom_substance, consommees, _CHAMPS_DUREE),
    }
    precis = [f for theme, fragments in themes.items() if theme in domaines for f in fragments]
    if precis or "mode_de_vie" not in domaines:
        return precis
    connus = [f for fragments in themes.values() for f in fragments if any(d["disponible"] for d in f.decouvertes)]
    return connus or [_absente("mode_de_vie", "Mode de vie")]


def _maladies(cas: dict, q: str) -> list[Fragment]:
    maladies = cas["contenu"]["antecedents_medicaux"]["maladies"]
    reponse = _liste(q, "antecedents_medicaux", "maladies", "Maladies", maladies, _CHAMPS_MALADIE)
    if not MALADIES_CONNUES.search(q):
        return reponse
    # Une maladie précise est demandée : ne parler que d'elle, ou de l'absence d'antécédent.
    enrichie = enrichir(q)
    retenues = [
        ligne for m, ligne in zip(maladies, reponse[0].decouvertes, strict=False)
        if mots_communs(enrichie, f"{m['nom']} {m['observation'] or ''}")
        or re.search(r"\baucun antecedent", normaliser(m["nom"]))
    ]
    if not retenues:
        return [Fragment(f"{NON_DISPONIBLE} : le dossier ne dit rien de cette maladie.")]
    return [Fragment(_phrase(f"Dans mes antécédents : {' ; '.join(d['valeur'] for d in retenues)}"), retenues)]


def _medicaux(cas: dict, q: str, domaines: set[str]) -> list[Fragment]:
    a = cas["contenu"]["antecedents_medicaux"]
    obstetricaux = a["obstetricaux"]
    precis = {"allergies", "chirurgies", "obstetricaux"} & domaines
    general = bool(re.search(r"\bantecedents?\b", q)) and not precis and "famille" not in domaines
    sortie = []
    if "maladies" in domaines and not precis:
        sortie += _maladies(cas, q)
    if "allergies" in domaines or (general and a["allergies"]):
        elements = [{**x, "nom": "Déclencheur non renseigné" if x["declencheur"] is None else x["declencheur"]}
                    for x in a["allergies"]]
        sortie += _liste(q, "antecedents_medicaux", "allergies", "Allergies", elements, _CHAMPS_ALLERGIE)
    if "chirurgies" in domaines or (general and a["chirurgies"]):
        sortie += _liste(q, "antecedents_medicaux", "chirurgies", "Chirurgies", a["chirurgies"], _CHAMPS_CHIRURGIE)
    if "obstetricaux" in domaines or (general and obstetricaux):
        o = obstetricaux or {"nombre_grossesses": None, "date": None}
        sortie.append(_simple("antecedents_medicaux", "grossesses", "Nombre de grossesses", o["nombre_grossesses"]))
        if o["date"]:
            sortie.append(_simple("antecedents_medicaux", "grossesse-date", "Date de la grossesse", o["date"]))
    return sortie


def _symptomes(cas: dict, q: str, enrichie: str) -> list[Fragment]:
    tous = list(enumerate(cas["contenu"]["symptomes"]))
    scores = [mots_communs(enrichie, s["nom"]) for _, s in tous]
    meilleur = max(scores, default=0)
    nommes = [couple for couple, score in zip(tous, scores, strict=True) if meilleur and score == meilleur]
    champs = [c for c in _CHAMPS_SYMPTOME if c.motif.search(q)]
    if not nommes:
        if SYMPTOMES_CONNUS.search(q) and not re.search(r"\bou (avez vous|a t il|a t elle) mal", q):
            return [Fragment(f"{NON_DISPONIBLE} : le dossier ne dit rien de ce signe.")]
        if examines := _examens_nommes(cas, enrichie):
            return examines
        general = re.search(r"\b(symptome|ressent|plainte|signes?\b|autre chose|vous sentez|se sent|que se passe|"
                            r"decrivez|racontez|mal\b)", q)
        if not champs and not general:
            return []
    if not tous:
        return [_absente("symptomes", "Symptômes", "symptomes")]

    cibles = nommes or tous
    if not champs:
        debut = "Voici ce que je peux en dire : " if nommes else "J'ai remarqué ceci : "
        return [Fragment(_phrase(debut + " ; ".join(s["nom"].lower() for _, s in cibles)),
                         [decouverte(f"symptomes-{i}", "symptomes", s["nom"], "Signalé") for i, s in cibles])]
    sortie = []
    for cle, libelle, _ in champs:
        connus = [(i, s) for i, s in cibles if s[cle]]
        if not connus:
            rang = nommes[0][0] if nommes else "tous"
            sortie.append(_absente("symptomes", _majuscule(libelle), f"symptomes-{rang}-{cle}"))
            continue
        texte = " ; ".join(f"{s['nom'].lower()}, {s[cle]}" for _, s in connus)
        sortie.append(Fragment(
            _phrase(f"{_majuscule(libelle)} : {texte}"),
            [decouverte(f"symptomes-{i}-{cle}", "symptomes", f"{s['nom']}, {libelle}", s[cle]) for i, s in connus],
        ))
    return sortie


# --- Réponse ---------------------------------------------------------------


def _domaines_de(q: str) -> set[str]:
    trouves = {d for d, motif in DOMAINES.items() if motif.search(q)}
    if "etat_civil" in trouves:
        trouves.discard("famille")
    if "famille" in trouves:
        trouves -= {"maladies", "allergies", "enfants"}
    # « Tension artérielle » est une constante, « hypertension » un antécédent.
    if MALADIES_CONNUES.search(q) and not trouves & {"famille", "traitement", "complementaire"}:
        trouves.add("maladies")
    return trouves


def _fragments(cas: dict, question: str) -> list[Fragment]:
    q, enrichie = normaliser(question), enrichir(question)
    domaines = _domaines_de(q)
    contenu = cas["contenu"]
    sortie = [*_identite(cas, domaines), *_vie(cas, q, domaines), *_medicaux(cas, q, domaines)]
    if "famille" in domaines:
        sortie.append(_simple("antecedents_familiaux", "famille", "Antécédents familiaux",
                              contenu["antecedents_familiaux"], "Dans la famille : "))
    if "traitement" in domaines:
        sortie += _liste(q, "traitement_en_cours", "traitement", "Traitement", contenu["traitements_en_cours"],
                         _CHAMPS_TRAITEMENT)
    if "constantes" in domaines or _constantes_demandees(cas, q):
        sortie += _constantes(cas, q)
    if "motif" in domaines:
        sortie.append(_simple("motif", "motif", "Motif", contenu["motif"], "Je viens pour ceci : "))
    if "examen" in domaines:
        sortie += _examen_physique(cas, enrichie)
    if "complementaire" in domaines and not sortie:
        sortie.append(Fragment(
            "Cet examen se demande dans le panneau Examens ; son résultat apparaîtra dans le dossier.",
            auteur="tuteur",
        ))
    return sortie or _symptomes(cas, q, enrichie)


def repondre(cas: dict, question: str, diagnostics: list[str]) -> dict:
    """Rend {message, decouvertes, constantes, examens_physiques}. `diagnostics` : noms à ne jamais confirmer."""
    if demande_diagnostic(question, diagnostics):
        fragments = [Fragment("Je ne peux pas vous donner le diagnostic : c'est à vous de le construire. "
                              "Poursuivez l'interrogatoire ou demandez une aide.", auteur="tuteur")]
    else:
        fragments = _fragments(cas, question) or [Fragment(
            f"{NON_DISPONIBLE} : question non reconnue. Reformulez avec un seul sujet, par exemple "
            "« Depuis quand avez-vous ces symptômes ? » ou « Prenez-vous un traitement ? ».", auteur="tuteur")]
    # Ce qui est connu d'abord, pour que « Non disponible » n'ouvre que les réponses vides.
    fragments.sort(key=lambda f: not f.connu)
    return {
        "message": {
            "auteur": "tuteur" if all(f.auteur == "tuteur" for f in fragments) else "patient",
            "texte": " ".join(f.texte for f in fragments),
            "disponible": any(f.connu for f in fragments),
        },
        "decouvertes": [d for f in fragments for d in f.decouvertes],
        "constantes": any(f.constantes for f in fragments),
        "examens_physiques": [rang for f in fragments for rang in f.rangs],
    }
