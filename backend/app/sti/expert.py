"""Module expert : solution de référence, classement, règles pondérées, barème, erreurs typiques et gravité.

Fonctions pures. `cas` est un dictionnaire (code, pathologie, contenu, synonymes_diagnostic…) et `seance`
celui décrit dans app/sti/seances.py.
"""

import re
from decimal import ROUND_HALF_UP, Decimal
from functools import reduce
from operator import add

from ..texte import cle, normaliser, racines, uniques

PENALITE_AIDE = 5
_PART_PAR_DEFAUT = 5  # Retrait par choix inutile quand rien n'est attendu.
_PARENTHESES = re.compile(r"\([^)]*\)")


def est_jouable(contenu: dict) -> list[str]:
    """Ce qui manque au cas pour qu'une séance aille jusqu'au bilan ; liste vide si rien ne manque."""
    s = contenu.get("solution") or {}
    aides = s.get("aides") or []
    controles = [
        ("le diagnostic", cle(s.get("diagnostic") or "")),
        ("la conduite à tenir", uniques(s.get("conduite_a_tenir") or [])),
        ("les quatre aides", len(aides) == 4 and all(a.strip() for a in aides)),
        ("l'explication", (s.get("explication") or "").strip()),
        ("au moins une source", s.get("sources")),
    ]
    return [libelle for libelle, present in controles if not present]


# --- Classement d'une réponse ----------------------------------------------


def _variantes(nom: str) -> list[str]:
    return [v for v in (cle(nom), cle(_PARENTHESES.sub(" ", nom))) if v]


def meme_nom(saisie: str, reference: str) -> bool:
    return not set(_variantes(saisie)).isdisjoint(_variantes(reference))


def classer(saisie: str, cas: dict) -> str:
    """« exact », « differentiel » ou « faux »."""
    solution = cas["contenu"]["solution"]
    if any(meme_nom(saisie, nom) for nom in (solution["diagnostic"], *cas["synonymes_diagnostic"])):
        return "exact"
    return "differentiel" if any(meme_nom(saisie, nom) for nom in solution["differentiels"]) else "faux"


# --- Règles pondérées ------------------------------------------------------


def _nom_de_reference(nom: str, cas: dict) -> str:
    solution = cas["contenu"]["solution"]
    classement = classer(nom, cas)
    if classement == "exact":
        return solution["diagnostic"]
    return next((d for d in solution["differentiels"] if meme_nom(nom, d)), nom)


def evaluer_hypotheses(cas: dict, proposees: list[str]) -> list[dict]:
    """Score de chaque hypothèse : somme des poids (-3 à +3) des indices clés, avec les arguments pour et contre.

    À ne montrer qu'après la conclusion : le meilleur score désigne le diagnostic.
    """
    solution = cas["contenu"]["solution"]
    poids = [(_nom_de_reference(p["hypothese"], cas), p["valeur"], indice["libelle"])
             for indice in solution["indices_cles"] for p in indice["poids"]]
    citees = {cle(_nom_de_reference(p, cas)) for p in proposees}
    analyse = []
    for nom in uniques([solution["diagnostic"], *solution["differentiels"], *(h for h, _, _ in poids)]):
        propres = [(valeur, libelle) for h, valeur, libelle in poids if cle(h) == cle(nom)]
        propres.sort(key=lambda p: -abs(p[0]))
        analyse.append({
            "hypothese": nom,
            "score": sum(valeur for valeur, _ in propres),
            "pour": [{"indice": libelle, "poids": valeur} for valeur, libelle in propres if valeur > 0],
            "contre": [{"indice": libelle, "poids": valeur} for valeur, libelle in propres if valeur < 0],
            "proposee": cle(nom) in citees,
        })
    return sorted(analyse, key=lambda a: -a["score"])


# --- Signes de gravité -----------------------------------------------------

_NEGATION = re.compile(r"\b(pas|ni|sans|aucune?|absence|absente?s?|non|normale?s?|normaux|negatif|negative)\b")


def _constats(contenu: dict) -> list[tuple[str, str]]:
    """Morceaux de phrase affirmés dans le dossier, avec l'identifiant de la découverte qui les montre."""
    textes = [
        *((f"symptomes-{i}", s["nom"]) for i, s in enumerate(contenu["symptomes"])),
        *((f"examen_physique-{i}", e["resultat"]) for i, e in enumerate(contenu["examen_physique"])),
        *((f"examens-{e['id']}", e["resultat"]) for e in contenu["examens_complementaires"]),
    ]
    morceaux = ((id, m) for id, texte in textes for m in re.split(r"[,;.]", texte or ""))
    return [(id, m) for id, m in morceaux if not _NEGATION.search(normaliser(m))]


def signes_presents(cas: dict) -> list[dict]:
    """Détection prudente : tous les mots du signe doivent figurer dans un même constat non nié.

    Un signe seulement chiffré n'est donc pas relevé.
    """
    constats = _constats(cas["contenu"])
    presents = []
    for signe in cas["contenu"]["solution"]["signes_gravite"]:
        mots = racines(_PARENTHESES.sub(" ", signe))
        preuves = [id for id, morceau in constats if mots and mots <= racines(morceau)]
        if preuves:
            presents.append({"signe": signe, "preuves": preuves})
    return presents


def signes_ignores(cas: dict, explores: list[str], justification: str) -> list[str]:
    """Signes présents que l'apprenant n'a ni explorés ni mentionnés."""
    mentionnes = racines(justification)

    def ignore(s: dict) -> bool:
        explore = any(id == p or id.startswith(f"{p}-") for id in explores for p in s["preuves"])
        return not explore and racines(s["signe"]).isdisjoint(mentionnes)

    return [re.sub(r"\s*\([^)]*\)", "", s["signe"]) for s in signes_presents(cas) if ignore(s)]


# --- Barème ----------------------------------------------------------------


def arrondir(valeur: float, decimales: int = 1) -> float:
    """Arrondi de Number.toFixed (moitié vers le haut), et non celui de round (moitié vers le pair)."""
    return float(Decimal(valeur).quantize(Decimal(1).scaleb(-decimales), ROUND_HALF_UP))


def points_avec_retrait(maximum: float, attendus: int, bons: int, mauvais: int) -> float:
    """Bonnes réponses au prorata, moins une part par mauvaise réponse, plancher à zéro."""
    part = maximum / attendus if attendus else _PART_PAR_DEFAUT
    base = bons * part if attendus else maximum
    return arrondir(max(0, base - mauvais * part), 2)


def _pluriel(n: int, mot: str) -> str:
    return f"{n} {mot}{'s' if n > 1 and not mot.endswith('x') else ''}"


def _ligne(critere: str, points: float, maximum: int, acquis: list[str], manques: list[str], commentaire: str) -> dict:
    return {"critere": critere, "points": points, "maximum": maximum, "acquis": acquis, "manques": manques,
            "commentaire": commentaire}


_COMMENTAIRES = {
    "exact": "Le diagnostic correspond à la référence.",
    "differentiel": "Ce diagnostic était à discuter, mais un autre explique mieux le tableau.",
    "faux": "Le tableau oriente vers un autre diagnostic.",
}


def calculer_bareme(seance: dict, reponse: dict) -> dict:
    """Note sur 100 : diagnostic 40, différentiels 20, examens 20, conduite 20, moins 5 points par aide."""
    cas = seance["cas"]
    solution = cas["contenu"]["solution"]
    reponse_donnee = any(a["niveau"] == 4 for a in seance["aides"])
    classement = classer(reponse["diagnostic"], cas)
    exact = classement == "exact" and not reponse_donnee

    differentiels = solution["differentiels"]
    cites = [d for d in differentiels if any(meme_nom(saisi, d) for saisi in reponse["differentiels"])]
    oublies = [d for d in differentiels if d not in cites]

    demandes = [e["source_id"] for e in seance["examens"] if e["demande"]]
    examens = cas["contenu"]["examens_complementaires"]
    indispensables = [e for e in examens if e["pertinence"] == "indispensable"]
    faits = [e["nom"] for e in indispensables if e["id"] in demandes]
    non_faits = [e["nom"] for e in indispensables if e["id"] not in demandes]
    inutiles = [e["nom"] for e in examens if e["pertinence"] == "inutile" and e["id"] in demandes]

    choisie = {c["id"]: c["id"] in reponse["conduites"] for c in seance["conduites"]}
    attendues = [c for c in seance["conduites"] if c["attendue"]]
    bonnes = [c["libelle"] for c in attendues if choisie[c["id"]]]
    manquees = [c["libelle"] for c in attendues if not choisie[c["id"]]]
    leurres = [c for c in seance["conduites"] if not c["attendue"] and choisie[c["id"]]]

    reference = [solution["diagnostic"]]
    bareme = [
        _ligne("diagnostic", 40 if exact else 0, 40, reference if exact else [], [] if exact else reference,
               "Le raisonnement complet a été donné par l'aide de niveau 4 : aucun point n'est compté."
               if reponse_donnee else _COMMENTAIRES[classement]),
        _ligne("differentiels", arrondir(20 * len(cites) / len(differentiels), 2) if differentiels else 20, 20,
               cites, oublies,
               f"{_pluriel(len(oublies), 'hypothèse')} de la référence à discuter aussi." if oublies
               else "Toutes les hypothèses de la référence sont discutées."),
        _ligne("examens", points_avec_retrait(20, len(indispensables), len(faits), len(inutiles)), 20,
               faits, non_faits,
               f"{len(faits)} sur {_pluriel(len(indispensables), 'examen')} indispensables, "
               f"{_pluriel(len(inutiles), 'examen')} sans apport ici."),
        _ligne("conduite", points_avec_retrait(20, len(attendues), len(bonnes), len(leurres)), 20,
               bonnes, manquees,
               f"{len(bonnes)} sur {_pluriel(len(attendues), 'conduite')} attendues, "
               f"{_pluriel(len(leurres), 'choix')} à écarter."),
    ]
    hypotheses = uniques([*seance["hypotheses_emises"], reponse["diagnostic"], *reponse["differentiels"]])
    explores = [d["id"] for d in seance["decouvertes"] if d["disponible"]] + [f"examens-{id}" for id in demandes]
    ignores = signes_ignores(cas, explores, reponse["justification"])
    retires = len(seance["aides"]) * PENALITE_AIDE
    total = reduce(add, (b["points"] for b in bareme))  # Et non sum(), qui compense les arrondis à la différence de JS.
    return {
        "bareme": bareme,
        "classement": classement,
        "erreurs": _erreurs_typiques(non_faits, hypotheses, oublies, inutiles, ignores),
        "points_retires": retires,
        "score": max(0, arrondir(total - retires)),
    }


def _erreurs_typiques(non_faits: list[str], hypotheses: list[str], oublies: list[str], inutiles: list[str],
                      ignores: list[str]) -> list[dict]:
    erreurs = []
    if non_faits:
        erreurs.append(("conclusion_prematuree", f"Conclusion posée sans : {', '.join(non_faits)}."))
    elif len(hypotheses) <= 1:
        erreurs.append(("conclusion_prematuree",
                        "Une seule hypothèse a été envisagée. Quel élément pourrait la contredire ?"))
    if oublies:
        erreurs.append(("differentiel_oublie", f"À discuter aussi : {', '.join(oublies)}."))
    if inutiles:
        erreurs.append(("examen_inutile", f"Sans effet sur la décision ici : {', '.join(inutiles)}."))
    if ignores:
        erreurs.append(("signe_gravite_ignore",
                        f"Présent dans ce cas, ni recherché ni mentionné : {', '.join(ignores)}."))
    return [{"type": type_, "detail": detail} for type_, detail in erreurs]
