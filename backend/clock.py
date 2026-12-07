"""The one place the backend reads the computer's clock, so tests can pin it."""

from datetime import date, datetime, timezone


def now() -> datetime:
    """The current time in UTC, to the millisecond, so two changes in the same second keep their order."""
    current = datetime.now(timezone.utc)
    return current.replace(microsecond=current.microsecond // 1000 * 1000)


def today() -> date:
    """The computer's local date. Used only for the close-date rules in S4."""
    return date.today()
