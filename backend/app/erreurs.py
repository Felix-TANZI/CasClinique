from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException


class ErreurMetier(Exception):
    def __init__(self, statut: int, code: str, message: str):
        super().__init__(message)
        self.statut, self.code, self.message = statut, code, message


def introuvable(quoi: str) -> ErreurMetier:
    return ErreurMetier(404, "introuvable", f"{quoi} introuvable.")


def interdit(message: str = "Vous n'avez pas accès à cette ressource.") -> ErreurMetier:
    return ErreurMetier(403, "acces_refuse", message)


def conflit(code: str, message: str) -> ErreurMetier:
    return ErreurMetier(409, code, message)


def refus_metier(code: str, message: str) -> ErreurMetier:
    return ErreurMetier(422, code, message)


def _reponse(statut: int, code: str, message: str) -> JSONResponse:
    return JSONResponse({"code": code, "message": message}, statut, {"Cache-Control": "no-store"})


_MESSAGES = {
    "missing": "champ obligatoire.",
    "string_too_short": "{min_length} caractère(s) au minimum.",
    "string_too_long": "{max_length} caractères au maximum.",
    "literal_error": "valeur non autorisée.",
    "too_long": "trop d'éléments.",
    "too_short": "pas assez d'éléments.",
    "union_tag_invalid": "type d'action inconnu.",
    "union_tag_not_found": "type d'action manquant.",
}
_ACTIONS = {"examen_physique", "examen", "ajouter_hypothese", "retirer_hypothese"}  # Ajoutés au chemin par Pydantic.


def installer(app: FastAPI) -> None:
    @app.exception_handler(ErreurMetier)
    async def metier(_: Request, e: ErreurMetier):
        return _reponse(e.statut, e.code, e.message)

    @app.exception_handler(RequestValidationError)
    async def saisie(_: Request, e: RequestValidationError):
        p = e.errors()[0]
        if p["type"] == "json_invalid":
            return _reponse(400, "json_invalide", "Contenu illisible.")
        if p["loc"] == ("body",) and p["type"] in ("missing", "model_attributes_type", "dict_type"):
            return _reponse(400, "requete_invalide", "Le corps de la requête doit être un objet JSON.")
        chemin = p["loc"][1:]
        champ = ".".join(str(x) for x in (chemin[1:] if chemin and chemin[0] in _ACTIONS else chemin))
        # Les ValueError levées dans app/schemas.py portent déjà un message en français.
        contexte = p.get("ctx") or {}
        if p["type"] == "value_error":
            message = str(contexte["error"])
        else:
            message = _MESSAGES.get(p["type"], "saisie invalide.").format(**contexte)
        return _reponse(422, "saisie_invalide", f"{champ} : {message}" if champ else message)

    @app.exception_handler(HTTPException)
    async def http(_: Request, e: HTTPException):
        if e.status_code == 404:
            return _reponse(404, "route_inconnue", "Cette ressource n'existe pas.")
        if e.status_code == 405:
            return _reponse(405, "methode_refusee", "Méthode non autorisée.")
        return _reponse(e.status_code, "erreur", str(e.detail))

    @app.exception_handler(Exception)
    async def interne(_: Request, __: Exception):
        return _reponse(500, "erreur_interne", "Le service a rencontré une erreur.")
