"""ApiError and the error codes in the team's error model."""

from dataclasses import dataclass, field

VALIDATION_FAILED = "validation_failed"
NOT_FOUND = "not_found"
CONTACT_IN_USE = "contact_in_use"
ACTIVITY_READ_ONLY = "activity_read_only"
INTERNAL_ERROR = "internal_error"


@dataclass
class ApiError(Exception):
    status: int
    code: str
    message: str
    details: list[dict] = field(default_factory=list)


def not_found(what: str) -> ApiError:
    return ApiError(404, NOT_FOUND, f"No {what} with that ID.")


def invalid(field_name: str, issue: str, message: str | None = None) -> ApiError:
    return ApiError(422, VALIDATION_FAILED, message or issue, [{"field": field_name, "issue": issue}])
