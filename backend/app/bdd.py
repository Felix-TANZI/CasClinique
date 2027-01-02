from collections.abc import Iterator
from datetime import UTC, datetime
from functools import lru_cache

from sqlalchemy import JSON, DateTime, create_engine, event
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.types import TypeDecorator

from .config import reglages

Json = JSON().with_variant(JSONB(), "postgresql")


class Instant(TypeDecorator):
    """Date toujours en UTC et avec fuseau, y compris sous SQLite."""

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect):
        return value.astimezone(UTC) if value else None

    def process_result_value(self, value: datetime | None, dialect):
        if value is None:
            return None
        return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


class Base(DeclarativeBase):
    pass


def creer_moteur(url: str, **options):
    if url.startswith("sqlite"):
        options.setdefault("connect_args", {"check_same_thread": False})
    moteur = create_engine(url, pool_pre_ping=True, **options)
    if url.startswith("sqlite"):
        event.listen(moteur, "connect", lambda c, _: c.execute("PRAGMA foreign_keys=ON"))
    return moteur


@lru_cache
def moteur():
    return creer_moteur(reglages().database_url)


def session_bdd() -> Iterator[Session]:
    """Dépendance FastAPI. Chaque route qui écrit appelle elle-même bdd.commit()."""
    with sessionmaker(moteur(), expire_on_commit=False)() as bdd:
        yield bdd
