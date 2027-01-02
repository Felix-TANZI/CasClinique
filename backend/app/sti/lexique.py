"""Vocabulaire du dialogue : synonymes courants, thèmes et constantes, sur texte normalisé (sans accent)."""

import re

from ..texte import normaliser


def _motifs(table: dict[str, str]) -> dict[str, re.Pattern[str]]:
    return {nom: re.compile(motif) for nom, motif in table.items()}


# Expressions courantes et leur équivalent dans un dossier.
_EQUIVALENCES = [(re.compile(motif), ajout) for motif, ajout in (
    (r"\b(mal|maux|douleurs?) (a |de |dans )?(la |votre |sa )?tete\b|\bmigraine", "cephalees"),
    (r"\bcephalee", "cephalees"),
    (r"\bventre|\bestomac|\babdom", "abdominale abdomen"),
    (r"\bpoitrine|\bthora", "thoracique thorax etau"),
    (r"\bsouffle\b|\bessouffl|\brespire[rz]?\b|\bdyspnee", "essoufflement dyspnee"),
    (r"\bvomi", "vomissements"),
    (r"\bnausee|\becoeur|\benvie de vomir", "nausees"),
    (r"\bfievre|\bfebrile|\bchaud\b", "fievre"),
    (r"\bfatigu|\basthenie|\bepuise", "fatigue asthenie"),
    (r"\bgonfl|\boedeme|\benfl", "gonflement oedemes"),
    (r"\bcourbatur|\bmuscl|\bmal partout", "courbatures myalgies"),
    (r"\bfrisson|\btrembl", "frissons"),
    (r"\bsueur|\btranspir", "sueurs"),
    (r"\bconstip|\bselles?\b", "constipation"),
    (r"\bdiarrh|\bselles?\b", "diarrhee"),
    (r"\bconvuls|\bcrises?\b", "convulsions"),
    (r"\bconscience|\bconnaissance|\bevanoui|\brepond\b|\bsomnol|\bconfus", "conscience somnolence confusion"),
    (r"\bvision|\bvue\b|\bvoir\b|\bvoyez|\byeux\b", "vision"),
    (r"\bboire\b|\bboit\b", "refus boire"),
    (r"\btouss", "toux"),
    (r"\basthmat", "asthme"),
    (r"\bhypertendu", "hypertension"),
    (r"\bpalu", "paludisme palustre"),
)]


def enrichir(question: str) -> str:
    q = normaliser(question)
    # « Trouble » est trop général pour désigner un symptôme à lui seul.
    return " ".join([re.sub(r"\btroubles?\b", "", q), *(ajout for motif, ajout in _EQUIVALENCES if motif.search(q))])


# Symptômes courants : permet de dire qu'un signe est absent du dossier.
SYMPTOMES_CONNUS = re.compile(
    r"\b(toux|touss|fievre|diarrh|vomi|nausee|frisson|cephalee|migraine|douleur|mal (a|au|aux|dans)|saign|"
    r"convuls|crises?\b|fatigu|essouffl|palpit|vertig|oedeme|gonfl|eruption|bouton|demange|constip|urin|"
    r"sueur|transpir|appetit|maigri|perdu du poids|vision|vue\b|somnol|confus|connaissance|vomissement|"
    r"crach|brulure|raideur)"
)

MALADIES_CONNUES = re.compile(
    r"\b(diabet|hypertens|hypertendu|asthm|drepano|vih\b|sida|epilep|tubercul|palu|typhoid|hepatit|cancer|"
    r"cardiaque|avc\b|ulcere|arthrose|vaccin|migraineu|insuffisance|anemi|cholesterol)"
)

DOMAINES = _motifs({
    "famille": r"\b(famil|parents?\b|pere\b|mere\b|freres?\b|soeurs?\b|heredit|fratrie|entourage)",
    "etat_civil": (
        r"\b(marie|celibataire|etat civil|situation (familiale|matrimoniale)|conjoint|divorce|veuf|veuve|"
        r"en couple)"
    ),
    "allergies": r"\ballerg",
    "chirurgies": r"\b(chirurg|operee?s?\b|operations?\b|interventions?\b)",
    "obstetricaux": r"\b(grossesse|enceinte|accouch|obstetri|gyneco|fausse couche)",
    "maladies": (
        r"\b(antecedents?\b|maladies?\b|deja (eu|ete|souffert|malade)|hospitalis|chronique|"
        r"problemes? de sante)"
    ),
    "traitement": (
        r"\b(traitements?\b|medicaments?\b|comprimes?\b|remedes?\b|automedic|posologie|ordonnance|pilule|"
        r"tisane|sirop|soign|prenez vous (du|de|des|un|une)\b)"
    ),
    "eau": r"\b(eau\b|puits\b|forage\b|robinet\b)",
    "moustiquaire": r"\bmoustiqu",
    "animal": r"\b(animal|animaux|chiens?\b|chats?\b|betail|volaille)",
    "voyages": r"\b(voyag|deplacements?\b|sejour|etranger\b)",
    "sport": r"\b(sport|activites? physiques?|exercices? physiques?)",
    "addictions": r"\b(tabac|fum(e|ez|er|eur|euse)\b|alcool|drogue|addict|cigarette|stupefiant)",
    "mode_de_vie": (
        r"\b(modes? de vie|habitudes?\b|hygiene|quotidien\b|logement|alimentation|ou (vivez|habitez|vit|"
        r"habite))"
    ),
    "age": r"\b(quel age|age\b)",
    "sexe": r"\b(sexe\b|homme ou (une )?femme|garcon ou (une )?fille)",
    "profession": r"\b(metier|profession|travail|emploi\b|dans la vie\b)",
    "enfants": r"\b(combien d enfants?|avez vous des enfants|nombre d enfants)",
    "groupe_sanguin": r"\b(groupe sanguin|rhesus)",
    "identite": r"\b(presentez vous|qui etes vous|identite|parlez (moi )?de vous)",
    "motif": (
        r"\b(amene|motif\b|pourquoi (venez|consultez|etes|avez)|que puis je|ne va pas|vous plaignez|"
        r"quel est (le|votre) probleme|qu avez vous\b$)"
    ),
    "examen": r"\b(examen (physique|clinique)|examiner?\b|auscult|palp|inspect)",
    "complementaire": (
        r"\b(analyses?\b|radio|scanner|echograph|irm\b|prise de sang|bilan (sanguin|biologique)|"
        r"hemocultur|coprocultur|tdr\b|ecg\b|electrocard|electroenceph|laboratoire|tests?\b|troponine|"
        r"glycemie|goutte epaisse|ponction|widal)"
    ),
    "constantes": r"\b(constantes?\b|signes vitaux|parametres vitaux)",
})

# Constantes : (question, nom dans le dossier, libellé, facultative). Une constante facultative n'est
# signalée absente que si le dossier la relève.
CONSTANTES = [(re.compile(question), re.compile(nom), libelle, facultative) for question, nom, libelle, facultative in (
    (r"\btemperature", r"temperature|^t$", "Température", False),
    (r"\b(tension|pression arterielle|ta\b)", r"tension|pression|^ta$", "Tension artérielle", False),
    (r"\b(frequence cardiaque|pouls|rythme cardiaque|fc\b)", r"cardiaque|pouls|^fc$", "Fréquence cardiaque", False),
    (r"\b(frequence respiratoire|rythme respiratoire|fr\b)", r"respiratoire|^fr$", "Fréquence respiratoire", False),
    (r"\b(saturation|spo2|oxygene)", r"saturation|spo2|oxygene", "Saturation en oxygène", False),
    (r"\b(combien pes|quel (est )?(votre |son |le )?poids|poids (actuel|du patient)|pesez)", r"^poids", "Poids", False),
    (r"\b(prise de poids|pris du poids|grossi)", r"^prise de poids", "Prise de poids", True),
    (r"\bconscience\b", r"^conscience", "Conscience", True),
    (r"\b(taille\b|mesurez vous)", r"^taille", "Taille", False),
)]

_DEMANDES_DIRECTES = re.compile(
    r"\b(diagnostic|solution|reponse|pathologie)\b"
    r"|\bquelle (est (la|ma|votre|sa) )?maladie (ai je|a t (il|elle)|est ce|s agit)"
    r"|\bnom de (la|ma|votre|sa) maladie|\bquelle est (la|ma|votre|sa) maladie\b"
    r"|\bqu est ce que (j ai|il a|elle a|le patient a|la patiente a)\b"
)
_PROPOSITION = re.compile(
    r"^(est ce (que c est |bien )?(un|une|le|la|l|du|de la)\b|c est |s agit il|serait ce|pensez vous a)"
)


def demande_diagnostic(question: str, diagnostics: list[str]) -> bool:
    """Demande directe de la réponse, quel que soit le diagnostic cité."""
    q = normaliser(question)
    if _DEMANDES_DIRECTES.search(q):
        return True
    if not _PROPOSITION.search(q):
        return False
    return bool(MALADIES_CONNUES.search(q)) or any(normaliser(d) in q for d in diagnostics)
