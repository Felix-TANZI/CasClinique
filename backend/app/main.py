from fastapi import FastAPI

from . import erreurs
from .routes import cas, comptes, extractions, seances


def creer_app() -> FastAPI:
    app = FastAPI(title="CasClinique", description="Outil pédagogique, pas clinique.", version="0.1.0")
    erreurs.installer(app)
    for module in (comptes, cas, seances, extractions):
        app.include_router(module.routeur)

    @app.get("/sante", include_in_schema=False)
    def sante():
        return {"etat": "ok"}

    return app


app = creer_app()
