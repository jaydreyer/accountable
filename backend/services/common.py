"""Small helpers shared by the services."""

from datetime import datetime, timezone

from .. import clock
from ..errors import invalid


def now_naive() -> datetime:
    """Now in UTC, without tzinfo, as stored in SQLite."""
    return clock.now().astimezone(timezone.utc).replace(tzinfo=None)


def to_naive_utc(value: datetime) -> datetime:
    if value.tzinfo is not None:
        value = value.astimezone(timezone.utc).replace(tzinfo=None)
    return value.replace(microsecond=0)


def utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value.replace(tzinfo=timezone.utc)


def money(cents: int) -> dict:
    return {"amount": int(cents), "currency": "USD"}


def require_present(fields: dict, labels: dict[str, str]) -> None:
    """In a PATCH, a required field may be left out but not set to null."""
    for name, label in labels.items():
        if name in fields and fields[name] is None:
            raise invalid(name, f"{label} is required")
