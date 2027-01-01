from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Reglages(BaseSettings):
    """Lus dans l'environnement ou dans .env : aucun secret dans le code."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./casclinique.db"
    jwt_secret: str = Field(min_length=32)
    duree_jeton_minutes: int = 30
    mot_de_passe_demo: str = ""


@lru_cache
def reglages() -> Reglages:
    return Reglages()  # type: ignore[call-arg]
