"""Seule source de l'heure : les tests la remplacent (monkeypatch sur horloge.maintenant)."""

from datetime import UTC, datetime


def maintenant() -> datetime:
    return datetime.now(UTC)


def iso(instant: datetime) -> str:
    return instant.astimezone(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")
