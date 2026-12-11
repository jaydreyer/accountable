"""The top-bar search: organizations, contacts and deals by any part of their name.

It reads the names and matches them here, with str.casefold(), so it treats the text as
plain text and works the same on SQLite and Postgres, accented letters included. SQLite's
own lower-casing only covers A to Z.
"""

from collections.abc import Sequence
from typing import Any

from fastapi import APIRouter
from sqlalchemy import select

from accountable import db
from accountable.crm import schemas
from accountable.crm.tables import contacts, deals, organizations

router = APIRouter()

SHOWN = 5
LONGEST = 100

_organizations = select(organizations.c.id, organizations.c.name, organizations.c.industry)
_contacts = select(contacts.c.id, contacts.c.name, organizations.c.name.label("organization_name")).select_from(
    contacts.outerjoin(organizations)
)
_deals = select(
    deals.c.id, deals.c.name, organizations.c.name.label("organization_name"), deals.c.value, deals.c.stage
).select_from(deals.outerjoin(organizations))


def search_text(q: str) -> str:
    """What to look for: trimmed, cut to LONGEST characters, then compared without case."""
    return q.strip()[:LONGEST].strip().casefold()


def best_matches(rows: Sequence[Any], wanted: str) -> dict[str, Any]:
    """Names that start with the text first, then the rest, each in name order."""
    found = [row._mapping for row in rows if wanted in row.name.casefold()]
    found.sort(key=lambda row: (not row["name"].casefold().startswith(wanted), row["name"].casefold(), row["id"]))
    return {"total": len(found), "matches": found[:SHOWN]}


@router.get("/search")
def search(q: str = "") -> schemas.SearchResults:
    wanted = search_text(q)
    if not wanted:
        nothing = {"total": 0, "matches": []}
        return schemas.SearchResults.model_validate({"organizations": nothing, "contacts": nothing, "deals": nothing})
    with db.reading() as conn:
        return schemas.SearchResults.model_validate(
            {
                "organizations": best_matches(conn.execute(_organizations).all(), wanted),
                "contacts": best_matches(conn.execute(_contacts).all(), wanted),
                "deals": best_matches(conn.execute(_deals).all(), wanted),
            }
        )
