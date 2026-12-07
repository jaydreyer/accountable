"""Opaque cursors over each collection's default order."""

import base64
import json

from sqlalchemy import Connection, Select

from .errors import invalid

DEFAULT_LIMIT = 20
MAX_LIMIT = 100


def encode_cursor(offset: int) -> str:
    raw = json.dumps({"o": offset}).encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def decode_cursor(cursor: str | None) -> int:
    if not cursor:
        return 0
    try:
        padded = cursor + "=" * (-len(cursor) % 4)
        offset = json.loads(base64.urlsafe_b64decode(padded))["o"]
        if not isinstance(offset, int) or offset < 0:
            raise ValueError
        return offset
    except Exception:
        raise invalid("cursor", "This cursor isn't valid. Start again without one.")


def paginate(conn: Connection, stmt: Select, cursor: str | None, limit: int, to_item) -> dict:
    offset = decode_cursor(cursor)
    rows = conn.execute(stmt.offset(offset).limit(limit + 1)).all()
    has_more = len(rows) > limit
    rows = rows[:limit]
    return {
        "data": [to_item(r) for r in rows],
        "pagination": {
            "next_cursor": encode_cursor(offset + limit) if has_more else None,
            "has_more": has_more,
        },
    }
