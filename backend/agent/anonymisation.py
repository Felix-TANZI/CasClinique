"""Anonymisation avant envoi, sur la machine de COMPUCLINIC. En cas de doute : masquer et signaler.

Méthode : règles + identifiants connus du dossier + listes (agent/lexique.py). LIMITE : aucune reconnaissance d'entités
par modèle de langue (spaCy, Presidio) n'est installée. Le nom d'un tiers absent du dossier, écrit en minuscules et sans
indice autour (« vu avec ngono hier »), n'est pas détecté. La relecture par l'expert reste donc obligatoire.
Pour ajouter un modèle : passer à `anonymiser` un objet ayant la forme de `DetecteurEntites`.
"""

import copy
import re
import unicodedata
from collections.abc import Iterable, Iterator, Sequence
from dataclasses import dataclass, field
from datetime import date
from difflib import SequenceMatcher
from typing import Protocol

from .lecture import Consultation, Identite
from .lexique import GRAMMAIRE, MOIS, PAYS, PROFESSIONS, REGION_DE, VILLES, VOCABULAIRE

NOM, DATE, LIEU, TEL, MAIL, NUMERO, LIEN, DOUTE = (
    "[NOM MASQUÉ]", "[DATE MASQUÉE]", "[LIEU MASQUÉ]", "[TÉLÉPHONE MASQUÉ]", "[E-MAIL MASQUÉ]", "[NUMÉRO MASQUÉ]",
    "[LIEN MASQUÉ]", "[MOT À VÉRIFIER]",
)
_RAISONS = {
    NOM: "Nom de personne possible", DATE: "Date précise possible", LIEU: "Lieu possible", TEL: "Téléphone possible",
    MAIL: "E-mail possible", NUMERO: "Numéro d'identification possible", LIEN: "Lien possible",
    DOUTE: "Mot inconnu en début de phrase, laissé dans le texte : vérifier que ce n'est pas un nom",
}


class DetecteurEntites(Protocol):
    def trouver(self, texte: str) -> Iterable[tuple[int, int, str]]:
        """(début, fin, marque) pour chaque entité, avec une marque de ce module : NOM, LIEU, DATE…"""


@dataclass
class Resultat:
    contenu: dict
    suspects: list[dict] = field(default_factory=list)  # {champ, extrait, raison}


def nettoyer(texte: str) -> str:
    """Retire les caractères invisibles qui couperaient un nom ou un numéro en deux, unifie espaces et apostrophes."""
    t = "".join(c for c in unicodedata.normalize("NFC", texte) if unicodedata.category(c) != "Cf")
    return re.sub(r"[^\S\n]", " ", t.replace("’", "'").replace("ʼ", "'"))


def plier(texte: str) -> str:
    """Minuscules sans accent, de MÊME longueur : une position trouvée ici vaut dans le texte d'origine."""
    return "".join((b if len(b := unicodedata.normalize("NFD", c)[0].lower()) == 1 else c) for c in texte)


def connu(mot: str) -> bool:
    mot = mot.replace("œ", "oe")
    return mot in GRAMMAIRE or any(m in VOCABULAIRE for m in (mot, re.sub(r"[sxe]$", "", mot), re.sub(r"es$", "", mot)))


# --- Règles, appliquées au texte plié ---------------------------------------------------------------------------------

_AVANT, _APRES = r"(?<![^\W\d_])", r"(?![^\W\d_])"  # Bords de mot ; « ngono1985 » et « _ngono » comptent aussi.
_CHIFFRES_EN_LETTRES = "zero|un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize"
_NOMBRES = _CHIFFRES_EN_LETTRES + "|vingt|trente|quarante|cinquante|soixante|quatre-vingts?|cent"
_JOURS = _CHIFFRES_EN_LETTRES + r"|vingt(?:[ -]et[ -]un|[ -]\w+)?|trente(?:[ -]et[ -]un)?|premier|1er|\d{1,2}"
_MOIS = rf"(?:{MOIS}|janv|fevr?|avr|juil|sept|oct|nov|dec)\b\.?"
_UNITES = r"(?:mg|ml|g|kg|ui|cel|copies|kcal|pas|m|cm|mm|l|dl|µ\w*|%|/|°)"
_SEP = r"[\s.\-]{0,3}"

_REGLES = [(re.compile(motif), marque) for motif, marque in (
    (r"[^\s,;:<>()]+@[^\s,;<>()]+", MAIL),
    (r"[\w.+-]+\s?(?:@|[(\[]\s?(?:at|a|arobase)\s?[)\]]|\s(?:at|arobase)\s)\s?[\w-]+"
     r"(?:\s?(?:\.|\bdot\b|\bpoint\b)\s?[\w-]+)*",
     MAIL),
    (r"(?:https?://|www\.|(?:facebook|instagram|tiktok|linkedin)\.com)\S+", LIEN),
    (r"(?<!\S)@\w{3,}", LIEN),
    (r"\b\d{4}[/.-]\d{1,2}[/.-]\d{1,2}(?:t[\d:.]+z?)?\b", DATE),
    (r"(?<!\d[/.-])\b\d{1,2}([/.-])\d{1,2}\1(?:\d{4}|\d{2})\b", DATE),
    (rf"\b(?:{_JOURS})\s+(?:{_MOIS})(?:\s+(?:19|20)\d{{2}}\b)?", DATE),
    (rf"\b(?P<cible>(?:{_MOIS})\s*(?:19|20)\d{{2}})\b", DATE),
    (rf"\b(?:en|depuis|debut|fin|mi|courant|de|d')[\s-]*(?P<cible>{_MOIS})", DATE),
    (r"\b(?:0?[1-9]|1[0-2])/(?:19|20)\d{2}\b", DATE),
    (r"\b(?:le|du|au)\s+(?P<cible>\d{1,2}[/-](?:0?[1-9]|1[0-2]))\b(?![/\d])", DATE),
    (r"(?:\+|\b00)\s?\(?\d(?:[\s.\-()/]{0,3}\d){7,13}", TEL),
    (r"\b(?:tel|telephone|portable|mobile|whatsapp|joindre|joignable|appeler|contact)\b\D{0,12}"
     r"(?P<cible>\d(?:[\s.\-/]{0,3}\d){5,})", TEL),
    (rf"(?<![\d,./])(?:6[25-9]|2[2-4])\d?(?:{_SEP}\d){{6,7}}(?![\d/]|,\d)", TEL),
    (r"(?<![\d,./])(?:6(?:[ ./-]\d{2}){4}|[26]\d{2}(?:/\d{2}){3})(?!\d)", TEL),
    (rf"\b(?:(?:{_NOMBRES})[\s,-]+){{4,}}(?:{_NOMBRES})\b", TEL),
    (r"\bb\.?\s?p\.?\s*:?\s*\d{2,6}\b(?!\s?/)", LIEU),
    (r"\b(?:dossier|matricule|cni|assurance|assure|passeport|police|cnps|carte|identifiant|ref|reference|n°|no|"
     r"num|numero)(?:\s*(?:n°|no\b|num\b|numero|:|#|\bd'\w+|\bde\b))*\s*(?P<cible>(?=[\w/-]*\d{3})[\w/-]+)", NUMERO),
    (r"\bn°\s*(?P<cible>[\w/-]*\d[\w/-]*)", NUMERO),
    (r"\b[a-z]{2,6}(?:[-/][\w]+)*[-/]\d{3,}[\w/-]*", NUMERO),
    (r"\b[a-z]{1,4}\d{4,}\w*", NUMERO),
    (rf"(?<![\d.,/])\d{{7,}}(?!\s?{_UNITES}|\d)", NUMERO),
)]
_ANNEE = re.compile(rf"(?<![\d.,/])(?:19|20)\d{{2}}(?!\d|[.,/]\d|\s?{_UNITES}(?![^\W\d_]))")
_AGE = re.compile(r"\b(?:agee?|homme|femme|patiente?|garcon|fille|enfant|monsieur|madame|personne)\s+(?:agee?\s+)?"
                  r"(?:de\s+)?(?P<cible>\d{1,3}\s*ans)\b")


def _alternative(noms: Iterable[str]) -> re.Pattern:
    tries = sorted(noms, key=len, reverse=True)
    return re.compile(_AVANT + "(?:" + "|".join(re.escape(n).replace(r"\-", "[ '-]") for n in tries) + ")" + _APRES)


_VILLES = _alternative(v for v in REGION_DE if v != "guider")  # « guider » est aussi un verbe.
_PAYS = _alternative(PAYS)
_LIEU_NOMME = re.compile(r"\b(?:quartier|village|rue|avenue|boulevard|carrefour|lieu-dit|marche|hopital|clinique|lycee|"
                         r"college|ecole|eglise|paroisse|camp|chefferie|habite|reside|demeurant|dispensaire)\b")
_CIVILITE = re.compile(r"\b(?:monsieur|madame|mademoiselle|mlle|mme|mrs?|dr|docteur|pr|professeur|maitre|me|m|soeur|"
                       r"frere|pasteur|abbe|major|chef|sieur|dame|veuve|infirmiere?)\b")
_INDICE_NOM = re.compile(r"\b(?:s'appelle|(?:pre|sur|de)?nommee?|appelee?|(?:adressee?|envoyee?|referee?|amenee?|"
                         r"transferee?)\s+par|nee|epouse|contact|signe|ep\.)(?![^\W\d_])")
_VERBE = re.compile(r"\s*(?:[,(]|\d|(?:se|s'|a|est|dit|presente|rapporte|signale|consulte|vient|refuse|habite|souffre|"
                    r"tousse|vomit|prend|declare|decrit|etait|ne|n')(?![^\W\d_]))")
_MOT = re.compile(r"(?:[NMnm]')?[^\W\d_]+")


_DEJA_MASQUE = re.compile(r"\[[A-ZÉ-]+ MASQUÉE?\]")
# « Somnolente, désorientée » : terminaisons d'adjectifs ou de termes médicaux. Un tel mot est signalé, pas masqué.
_TERMINAISON = re.compile(r".{3,}(?:ees?|ives?|ente?s?|ante?s?|iques?|ions?|ites?|oses?|eux|euses?|ales?|aires?|"
                          r"ies?|tes?)")


class _Reperage:
    """Positions à masquer dans un texte. La première règle qui couvre une zone donne la marque."""

    def __init__(self, texte: str, identite: Identite, narratif: bool, numerique: bool):
        self.texte, self.plie = texte, plier(texte)
        self.marques: list[tuple[int, int, str]] = []
        self.mots = [(m.start(), m.end(), self.plie[m.start():m.end()]) for m in _MOT.finditer(texte)]
        lettres = [c for c in texte if c.isalpha()]
        self.capitales = len(lettres) >= 12 and sum(c.isupper() for c in lettres) > 0.7 * len(lettres)
        for m in _DEJA_MASQUE.finditer(texte):
            self.marquer(*m.span(), m.group())
        connus = list(motifs_connus(identite))
        self.connus((m, marque) for m, marque in connus if marque != NOM)
        for regle, marque in _REGLES:
            self.regle(regle, marque)
        if not numerique:  # Une valeur seule comme « 2000 » est une mesure, pas une année.
            self.regle(_ANNEE, DATE)
        self.lieux()
        self.connus((m, marque) for m, marque in connus if marque == NOM)
        self.noms(identite, narratif)

    def marquer(self, debut: int, fin: int, marque: str) -> None:
        if fin > debut:
            self.marques.append((debut, fin, marque))

    def regle(self, motif: re.Pattern, marque: str) -> None:
        for m in motif.finditer(self.plie):
            self.marquer(*m.span("cible" if "cible" in motif.groupindex else 0), marque)

    def connus(self, motifs: Iterable[tuple[re.Pattern, str]]) -> None:
        for motif, marque in motifs:
            for m in motif.finditer(self.plie):
                # « Ba » ou « Ze » sont des noms, « ba » une syllabe : pour deux lettres, la majuscule est exigée.
                if marque != NOM or m.end() - m.start() > 2 or self.texte[m.start()].isupper():
                    self.marquer(*m.span(), marque)

    def lieux(self) -> None:
        self.regle(_VILLES, LIEU)
        self.regle(_PAYS, LIEU)
        for m in re.finditer(r"\b(?:Guider|GUIDER)\b", self.texte):
            self.marquer(*m.span(), LIEU)
        for m in _LIEU_NOMME.finditer(self.plie):
            self.suite(m.end(), LIEU)

    def suite(self, position: int, marque: str, apres_civilite: bool = False, majuscule: bool = False) -> None:
        """Marque les mots qui suivent un indice (« Dr », « quartier ») : 4 au plus."""
        debut = fin = None
        premier_en_minuscules = False
        for d, f, mot in self.mots:
            if d < position or fin and d < fin:
                continue
            # Après un mot entier, un point finit la phrase ; après une initiale, le nom continue.
            initiale = fin and not self.texte[fin - 2:fin - 1].isalpha()
            lien = r"[\s.:('\-]{0,4}" if fin is None else r"\.?[ -]?" if initiale else r"[ -]"
            if not re.fullmatch(lien, self.texte[fin or position:d]):
                break
            if fin is None and marque == LIEU and mot in ("de", "du", "des", "d", "l", "la", "le", "les", "a", "au"):
                position = f
                continue
            capitale = self.texte[d].isupper()
            nom_sur = apres_civilite and capitale and not fin and not self.capitales  # « Mme Constant »
            if mot in GRAMMAIRE or (connu(mot) and not nom_sur):
                break
            if not capitale and (majuscule or (fin and not premier_en_minuscules)):
                break
            premier_en_minuscules = premier_en_minuscules or (fin is None and not capitale)
            debut, fin = d if debut is None else debut, f
            if self.texte[debut:fin].count(" ") >= 3:
                break
        if fin:
            self.marquer(debut, fin, marque)

    def noms(self, identite: Identite, narratif: bool) -> None:
        for m in _CIVILITE.finditer(self.plie):
            court = m.group() in ("m", "me", "pr")  # « 2 m », « il me dit », « PR allongé »
            if not court or self.texte[m.start()].isupper():
                self.suite(m.end(), NOM, apres_civilite=True, majuscule=court)
        for m in _INDICE_NOM.finditer(self.plie):
            self.suite(m.end(), NOM)
        cles = [c for n in identite.noms for c in _cles_nom(n) if len(c) >= 5]
        for i, (d, f, mot) in enumerate(self.mots):
            if connu(mot):
                continue
            if len(mot) >= 5 and any(SequenceMatcher(None, mot, c).ratio() >= 0.85 for c in cles):
                self.marquer(d, f, NOM)  # Nom du dossier mal orthographié
            if not self.texte[d].isupper() or f - d < 2:
                continue
            debut_phrase = not self.texte[:d].strip(" -•(\"«") or re.search(r"[.!?\n][\s\-•(\"«]*$", self.texte[:d])
            suivant = self.mots[i + 1] if i + 1 < len(self.mots) else None
            nom_compose = (suivant and self.texte[suivant[0]].isupper() and not connu(suivant[2])
                           and self.texte[f:suivant[0]] in (" ", "-"))
            if not debut_phrase or nom_compose or (narratif and self.sujet(mot, f)):
                self.marquer(d, f, NOM)
            elif narratif:
                self.marquer(d, f, DOUTE)

    def sujet(self, mot: str, fin: int) -> bool:
        """« Ngono, 34 ans » ou « Ngono se plaint » : le premier mot de la phrase semble être une personne."""
        m = _VERBE.match(self.plie, fin)
        if not m or self.texte[fin:m.end()].strip() == "à":
            return False
        return not (m.group().strip() in (",", "(") and _TERMINAISON.fullmatch(mot))

    def zones(self) -> list[tuple[int, int, str]]:
        """Réunit les zones qui se touchent ; un doute s'efface devant toute autre marque."""
        rang = {id(m): (m[2] == DOUTE, n) for n, m in enumerate(self.marques)}
        zones: list[list] = []
        for m in sorted(self.marques, key=lambda m: m[:2]):
            d, f, marque = m
            derniere = zones[-1] if zones else None
            voisins = derniere and marque == derniere[2] != DOUTE and marque in (NOM, LIEU) and re.fullmatch(
                r"[ .\-]{0,2}", self.texte[derniere[1]:d] if d > derniere[1] else "")
            if derniere and (d < derniere[1] or voisins):
                derniere[1] = max(f, derniere[1])
                if rang[id(m)] < derniere[3]:
                    derniere[2], derniere[3] = marque, rang[id(m)]
            else:
                zones.append([d, f, marque, rang[id(m)]])
        for z in zones:
            if z[2] == NOM:  # Initiales collées au nom : « J.-P. Mbarga », « Mbarga P. »
                avant = re.search(r"(?:(?<!\w)[A-Z]\.[ -]?)+$", self.texte[:z[0]])
                apres = re.match(r" [A-Z]\.(?!\w)", self.texte[z[1]:])
                z[0], z[1] = avant.start() if avant else z[0], z[1] + (apres.end() if apres else 0)
        return [(d, f, marque) for d, f, marque, _ in zones]


def _cles_nom(nom: str) -> list[str]:
    ignores = {"de", "du", "des", "la", "le", "les", "et", "epouse", "ep", "ne", "nee", "dr", "pr", "m", "mr", "mme",
               "mlle", "docteur", "professeur", "monsieur", "madame", "veuve"}
    return [m for m in re.split(r"[^\w']+", plier(nettoyer(nom))) if len(m) >= 2 and m not in ignores]


def motifs_connus(identite: Identite) -> Iterator[tuple[re.Pattern, str]]:
    """Les identifiants du dossier, quelle que soit leur écriture : accents, casse, séparateurs."""
    for mail in identite.emails:
        yield re.compile(re.escape(plier(nettoyer(mail)))), MAIL
    for tel in identite.telephones:
        chiffres = re.sub(r"\D", "", tel)[-9:]
        if len(chiffres) >= 6:
            yield re.compile(r"(?:\+?\(?237\)?\D{0,3})?" + r"\D{0,3}".join(chiffres)), TEL
    for numero in identite.numeros:
        signes = re.findall(r"[^\W_]", plier(numero))
        if len(signes) >= 4:
            yield re.compile(r"(?<!\w)" + r"[\W_]{0,2}".join(signes) + r"(?!\w)"), NUMERO
    for lieu in identite.lieux:
        for mot in re.findall(r"[^\W\d_]{4,}", plier(nettoyer(lieu))):
            if not connu(mot):
                yield re.compile(_AVANT + mot + _APRES), LIEU
    for nom in identite.noms:
        for cle in _cles_nom(nom):
            yield re.compile(_AVANT + re.escape(cle).replace("'", "[ '-]?") + _APRES), NOM


def _rendre(texte: str, zones: Sequence[tuple[int, int, str]], doutes: bool) -> str:
    morceaux, fin = [], 0
    for d, f, marque in zones:
        if marque != DOUTE or doutes:
            morceaux += [texte[fin:d], marque]
            fin = f
    return "".join(morceaux) + texte[fin:]


def masquer_texte(texte: str, identite: Identite = Identite(),  # noqa: B008 (non modifiable)
                  detecteurs: Sequence[DetecteurEntites] = (), *,
                  narratif: bool = True, reference: date | None = None) -> tuple[str, dict | None]:
    """(texte masqué, signalement {extrait, raison} ou None). `reference` sert à écrire l'âge en tranche."""
    texte = nettoyer(texte)
    numerique = re.fullmatch(r"[\d\s.,/<>+\-]+", texte) is not None
    reperage = _Reperage(texte, identite, narratif, numerique)
    for detecteur in detecteurs:
        for zone in detecteur.trouver(texte):
            reperage.marquer(*zone)
    zones = reperage.zones()
    propre = _tranches_dans_texte(_rendre(texte, zones, doutes=False))
    if not zones:
        return propre, None
    extrait = _tranches_dans_texte(_rendre(texte, zones, doutes=True))
    debut = max(0, extrait.find("[") - 60)
    raisons = dict.fromkeys(_RAISONS.get(m, "Entité possible") for _, _, m in zones)
    return propre, {"extrait": extrait[debut:debut + 200], "raison": " ; ".join(raisons)}


# --- Généralisation ---------------------------------------------------------------------------------------------------


def tranche_age(annees: int) -> str:
    if annees < 2:
        return "Moins de 2 ans"
    if annees >= 80:
        return "80 ans et plus"
    bornes = [(2, 5), (6, 9), (10, 14), (15, 19)] + [(d, d + 9) for d in range(20, 80, 10)]
    bas, haut = next(b for b in bornes if b[0] <= annees <= b[1])
    return f"{bas}-{haut} ans"


def _tranches_dans_texte(texte: str) -> str:
    plie = plier(texte)
    for m in reversed(list(_AGE.finditer(plie))):
        d, f = m.span("cible")
        tranche = tranche_age(int(re.match(r"\d+", plie[d:f]).group()))
        texte = texte[:d] + tranche[0].lower() + tranche[1:] + texte[f:]
    return texte


def age_a(naissance: date, jour: date) -> int:
    return jour.year - naissance.year - ((jour.month, jour.day) < (naissance.month, naissance.day))


def _date_complete(texte: str) -> date | None:
    t = re.sub(r"^(?:depuis |des )?(?:le |du )?", "", plier(nettoyer(texte)).strip())
    try:
        if m := re.fullmatch(r"(\d{4})-(\d{2})-(\d{2})(?:t[\d:.]+z?)?", t):
            return date(*map(int, m.groups()))
        if m := re.fullmatch(r"(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})", t):
            return date(*map(int, reversed(m.groups())))
        if m := re.fullmatch(rf"(\d{{1,2}}|1er) ({MOIS}) (\d{{4}})", t):
            return date(int(m[3]), MOIS.split("|").index(m[2]) + 1, int(m[1].removesuffix("er")))
    except ValueError:
        pass
    return None


def date_relative(texte: str, reference: date) -> str | None:
    """« 2026-03-05 » devient « il y a 5 jours ». None si le texte n'est pas une date seule, ou si elle est future."""
    if m := re.fullmatch(r"(?:depuis |en )?((?:19|20)\d{2})", plier(nettoyer(texte)).strip()):
        ans = reference.year - int(m[1])
        return None if ans < 0 else "dans l'année" if ans == 0 else f"il y a environ {ans} an{'s' * (ans > 1)}"
    jour = _date_complete(texte)
    if not jour or jour > reference:
        return None
    n = (reference - jour).days
    if n == 0:
        return "le jour même"
    if n < 14:
        return f"il y a {n} jour{'s' * (n > 1)}"
    if n < 60:
        return f"il y a {n // 7} semaines"
    return f"il y a {n // 30} mois" if n < 730 else f"il y a {round(n / 365)} ans"


def region(lieu: str) -> str | None:
    t = plier(nettoyer(lieu)).strip()
    if m := _VILLES.search(t):
        return f"Région {REGION_DE[re.sub("[ ']", '-', m.group())]}"
    if t == "guider":
        return "Région Nord"
    connue = next((r for r in VILLES if re.fullmatch(rf"(?:region )?(?:du |de l'|de la )?{plier(r)}", t)), None)
    return f"Région {connue}" if connue else "Hors du Cameroun" if _PAYS.search(t) else None


def _generaliser(contenu: dict, suspects: list[dict]) -> None:
    """Combinaisons identifiantes : profession, enfants et voyages réduits à des catégories, puis comptés."""
    p = contenu["donnees_personnelles"]
    if p["profession"]:
        metier = plier(nettoyer(p["profession"]))
        p["profession"] = next((c for d, c in PROFESSIONS.items() if metier.startswith(d)), None)
        if not p["profession"]:
            p["profession"] = "[PROFESSION MASQUÉE]"
            suspects.append({"champ": "donnees_personnelles.profession", "extrait": p["profession"],
                             "raison": "Profession peu courante, masquée car elle peut identifier la personne"})
    if p["nombre_enfants"]:
        n = int(m.group()) if (m := re.search(r"\d+", p["nombre_enfants"])) else None
        p["nombre_enfants"] = None if n is None else ("0" if n == 0 else "1 à 2" if n < 3 else "3 à 4" if n < 5
                                                      else "5 ou plus")
    for i, voyage in enumerate(contenu["mode_de_vie"]["voyages"]):
        voyage["lieu"] = region(voyage["lieu"]) or LIEU
        if voyage["lieu"] == LIEU:
            suspects.append({"champ": f"mode_de_vie.voyages.{i}.lieu", "extrait": LIEU, "raison": _RAISONS[LIEU]})
    indices = {
        "profession": p["profession"], "état civil avec nombre d'enfants": p["etat_civil"] and p["nombre_enfants"],
        "voyages": contenu["mode_de_vie"]["voyages"],
        "obstétricaux": contenu["antecedents_medicaux"]["obstetricaux"],
    }
    presents = [nom for nom, valeur in indices.items() if valeur]
    if len(presents) >= 2:
        suspects.append({"champ": "donnees_personnelles", "extrait": ", ".join(presents),
                         "raison": "Combinaison d'informations pouvant identifier la personne"})


_DATES = re.compile(r"symptomes\.\d+\.debut|traitements_en_cours\.\d+\.debut|"
                    r"antecedents_medicaux\.(?:maladies\.\d+\.periode|chirurgies\.\d+\.date|obstetricaux\.date)")
_NARRATIFS = re.compile(r"motif|antecedents_familiaux|.*\.(?:observation|evolution|resultat|manifestation|declencheur|"
                        r"activite_declenchante|traitement)")
_NON_TEXTE = re.compile(r"solution\..*|.*\.(?:id|pertinence)|donnees_personnelles\.(?:age|sexe|nombre_enfants)")


def _parcourir(valeur, chemin: str = "") -> Iterator[tuple[dict | list, str | int, str, str]]:
    """(contenant, clé, chemin, texte) pour chaque texte du cas : un champ ajouté plus tard n'est pas oublié."""
    for cle, v in list(valeur.items() if isinstance(valeur, dict) else enumerate(valeur)):
        ici = f"{chemin}.{cle}" if chemin else str(cle)
        if isinstance(v, str):
            yield valeur, cle, ici, v
        elif isinstance(v, dict | list):
            yield from _parcourir(v, ici)


def anonymiser(contenu: dict, consultation: Consultation, detecteurs: Sequence[DetecteurEntites] = ()) -> Resultat:
    """`contenu` : sortie de `structurer`. L'original n'est pas modifié."""
    c, identite, suspects = copy.deepcopy(contenu), consultation.identite, []
    if identite.date_naissance:
        annees = age_a(identite.date_naissance, consultation.date)
        c["donnees_personnelles"]["age"] = tranche_age(annees) if 0 <= annees <= 130 else None
    _generaliser(c, suspects)
    deja_generalises = re.compile(r"donnees_personnelles\.profession|mode_de_vie\.voyages\.\d+\.lieu")
    for contenant, cle, chemin, texte in _parcourir(c):
        if _NON_TEXTE.fullmatch(chemin) or deja_generalises.fullmatch(chemin):
            continue
        if _DATES.fullmatch(chemin) and (relative := date_relative(texte, consultation.date)):
            contenant[cle] = relative
            continue
        narratif = _NARRATIFS.fullmatch(chemin) is not None
        contenant[cle], suspect = masquer_texte(texte, identite, detecteurs, narratif=narratif)
        if suspect:
            suspects.append({"champ": chemin, **suspect})
    for i, _ in enumerate(c["examens_complementaires"]):
        suspects.append({"champ": f"examens_complementaires.{i}.pertinence", "extrait": "pertinent",
                         "raison": "Valeur provisoire : l'expert doit fixer la pertinence de l'examen"})
    return Resultat(c, suspects)


def identifiant_restant(resultat: Resultat, identite: Identite) -> bool:
    """Dernier contrôle avant l'envoi : un seul identifiant connu encore présent, et le cas ne part pas."""
    motifs = [(m, marque) for m, marque in motifs_connus(identite)]
    textes = [t for _, _, chemin, t in _parcourir(resultat.contenu) if not _NON_TEXTE.fullmatch(chemin)]
    for texte in textes + [s["extrait"] for s in resultat.suspects]:
        sans_marques = re.sub(r"\[[^\]]*\]", "|", texte)
        plie = plier(sans_marques)
        for motif, marque in motifs:
            for m in motif.finditer(plie):
                if marque != NOM or m.end() - m.start() > 2 or sans_marques[m.start()].isupper():
                    return True
    return False
