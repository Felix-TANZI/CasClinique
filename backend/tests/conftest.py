import os

os.environ["DUREE_JETON_MINUTES"] = "30"  # Ne dépend pas du .env local.
os.environ["JWT_SECRET"] = "secret-de-test-" * 3
os.environ["DATABASE_URL"] = "sqlite://"
MOT_DE_PASSE = "mot-de-passe-de-test"

from datetime import timedelta  # noqa: E402

import pytest  # noqa: E402
from argon2 import PasswordHasher  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import StaticPool, make_url  # noqa: E402
from sqlalchemy.orm import Session, sessionmaker  # noqa: E402

from app import horloge, securite  # noqa: E402
from app.amorce import amorcer  # noqa: E402
from app.bdd import Base, creer_moteur, session_bdd  # noqa: E402
from app.main import creer_app  # noqa: E402
from app.modeles import Compte  # noqa: E402

# Argon2 allégé : les tests vérifient les règles, pas le coût du hachage.
securite._argon = PasswordHasher(time_cost=1, memory_cost=8, parallelism=1)


class Temps:
    def __init__(self):
        self._reel = horloge.maintenant
        self.decalage = timedelta()

    def maintenant(self):
        return self._reel() + self.decalage

    def avancer(self, **duree):
        self.decalage += timedelta(**duree)


@pytest.fixture
def temps(monkeypatch):
    """temps.avancer(minutes=30) déplace l'horloge de l'application."""
    t = Temps()
    monkeypatch.setattr(horloge, "maintenant", t.maintenant)
    return t


@pytest.fixture
def fabrique():
    """Base neuve, avec les 6 cas, 2 spécialités et 5 comptes. En mémoire, ou PostgreSQL si TEST_DATABASE_URL existe."""
    url = os.environ.get("TEST_DATABASE_URL")
    if url:
        # Les tables sont effacées à chaque test : le nom de la base doit le permettre explicitement.
        assert make_url(url).database.endswith("_test"), "TEST_DATABASE_URL doit désigner une base nommée …_test."
        moteur = creer_moteur(url)
        Base.metadata.drop_all(moteur)
    else:
        moteur = creer_moteur("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(moteur)
    f = sessionmaker(moteur, expire_on_commit=False)
    with f() as s:
        amorcer(s, MOT_DE_PASSE)
    yield f
    moteur.dispose()


@pytest.fixture
def bdd(fabrique) -> Session:
    with fabrique() as s:
        yield s


@pytest.fixture
def app(fabrique):
    def session():
        with fabrique() as s:
            yield s

    application = creer_app()
    application.dependency_overrides[session_bdd] = session
    return application


@pytest.fixture
def client(app, fabrique):
    """client("admin") : client HTTP déjà connecté ; client(None) : anonyme. Ne passe pas par /auth/login."""

    def ouvrir(identifiant: str | None) -> TestClient:
        c = TestClient(app, raise_server_exceptions=True)
        if identifiant:
            with fabrique() as s:
                compte = s.query(Compte).filter_by(identifiant_cle=identifiant).one()
                jeton, _ = securite.creer_jeton(s, compte)
                s.commit()
            c.headers["Authorization"] = f"Bearer {jeton}"
        return c

    return ouvrir
