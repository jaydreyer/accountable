"""Shared bits for the routes: the transaction helper and documented error responses."""

from fastapi import Request

from ..schemas import ErrorResponse

_CATALOG = {
    "validation_failed": (422, "A field is missing or invalid."),
    "not_found": (404, "No record with that ID."),
    "contact_in_use": (409, "The contact is the main contact of one or more deals (D2)."),
    "activity_read_only": (409, "Stage-change entries can't be edited or deleted (R5)."),
    "internal_error": (500, "Something unexpected went wrong."),
}


def tx(request: Request):
    """One transaction for the whole request."""
    return request.app.state.engine.begin()


def errors(*codes: str, validation: bool = True) -> dict:
    """OpenAPI responses for the error codes an operation can return.

    `validation_failed` is included unless the operation takes no parameters at all.
    """
    by_status: dict[int, list[str]] = {}
    wanted = dict.fromkeys(((*codes, "validation_failed") if validation else codes) + ("internal_error",))
    for code in sorted(wanted, key=lambda c: _CATALOG[c][0]):
        status, _ = _CATALOG[code]
        by_status.setdefault(status, []).append(code)
    responses = {}
    for status, status_codes in by_status.items():
        first = status_codes[0]
        responses[status] = {
            "model": ErrorResponse,
            "description": "; ".join(f"`{c}`: {_CATALOG[c][1]}" for c in status_codes),
            "content": {
                "application/json": {
                    "example": {
                        "error": {
                            "code": first,
                            "message": _CATALOG[first][1],
                            "details": [],
                            "request_id": "req_4k2m9q7x1a",
                        }
                    }
                }
            },
        }
    return responses
