"""Un libellé affiché avant la conclusion ne doit pas nommer la maladie cherchée."""

import re

_AVANT, _APRES = r"(?<![^\W_])", r"(?![^\W_])"  # Ni lettre ni chiffre accolé.


def _echapper(nom: str) -> str:
    return re.sub("['’]", "['’]", re.escape(nom))


def masquer_diagnostic(texte: str, cas: dict) -> str:
    noms = [cas["contenu"]["solution"]["diagnostic"], cas["pathologie"], *cas["synonymes_diagnostic"]]
    noms = sorted((n.strip() for n in noms if len(n.strip()) >= 3), key=len, reverse=True)
    if not noms:
        return texte
    alternatives = "|".join(map(_echapper, noms))
    motif = re.compile(rf"{_AVANT}(d['’]une? |d['’]|l['’]|une? |l[ae] )?(?:{alternatives}){_APRES}", re.IGNORECASE)
    return motif.sub(lambda m: ("de " if (m[1] or "").lower().startswith("d") else "") + "cette maladie", texte)
