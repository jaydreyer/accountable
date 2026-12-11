"""Everyone who has signed in, their names and initials, and GET /api/me.

A person's name is the display name from their Supabase user metadata, or their
email if they have none (U9). Records point at this table to say who added and
last changed them, and nothing ever deletes a row, so a removed person's records
keep their name.
"""

import re
import threading
from collections.abc import Mapping
from typing import Annotated, Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import Column, Connection, DateTime, FromClause, Label, Table, Text, insert, select, update

from accountable import auth, db

users = Table(
    "users",
    db.metadata,
    # The person's Supabase user id, used as is.
    Column("id", Text, primary_key=True),
    Column("email", Text, nullable=False),
    Column("display_name", Text),
    Column("created_at", DateTime, nullable=False, default=db.utc_now),
    Column("updated_at", DateTime, nullable=False, default=db.utc_now, onupdate=db.utc_now),
    **db.TABLE_OPTIONS,
)

# The last row written for each person, so a request only writes when a name or
# email has changed.
_remembered: dict[str, tuple[str, str | None]] = {}
_remembered_lock = threading.Lock()


def name_of(display_name: str | None, email: str) -> str:
    return (display_name or "").strip() or email


def initials(display_name: str | None, email: str) -> str:
    """The first letters of the first and last words of the name. With no name, the
    first letter of the email and the letter after its first dot, dash or underscore
    before the @, if there is one.
    """
    words = (display_name or "").split()
    if words:
        letters = words[0][0] + (words[-1][0] if len(words) > 1 else "")
    else:
        local = email.split("@")[0]
        parts = re.split(r"[._-]", local, maxsplit=1)
        letters = local[:1] + (parts[1][:1] if len(parts) > 1 else "")
    return letters.upper()


def name_or_none(display_name: str | None, email: str | None) -> str | None:
    """A recorded person's name, or None for a record nobody added, which shows "Sample data"."""
    return None if email is None else name_of(display_name, email)


class People:
    """Who added a record and who last changed it, joined from the users table.

    Each record's query adds these columns and joins, then names() turns a row's
    columns into created_by_name and updated_by_name.
    """

    def __init__(self, table: Table, *, prefix: str = ""):
        self.table = table
        self.creator = users.alias(f"{prefix}{table.name}_creator")
        self.changer = users.alias(f"{prefix}{table.name}_changer")

    def join(self, from_clause: FromClause) -> FromClause:
        return from_clause.outerjoin(self.creator, self.table.c.created_by == self.creator.c.id).outerjoin(
            self.changer, self.table.c.updated_by == self.changer.c.id
        )

    def columns(self) -> list[Label]:
        return [
            self.creator.c.display_name.label("creator_display_name"),
            self.creator.c.email.label("creator_email"),
            self.changer.c.display_name.label("changer_display_name"),
            self.changer.c.email.label("changer_email"),
        ]


def names(row: Mapping[str, Any]) -> dict[str, str | None]:
    return {
        "created_by_name": name_or_none(row["creator_display_name"], row["creator_email"]),
        "updated_by_name": name_or_none(row["changer_display_name"], row["changer_email"]),
    }


def is_remembered(person: auth.Person) -> bool:
    with _remembered_lock:
        return _remembered.get(person.id) == (person.email, person.display_name)


def forget_everyone() -> None:
    """For a database that's been swapped for another, as the tests do."""
    with _remembered_lock:
        _remembered.clear()


def remember(conn: Connection, person: auth.Person) -> None:
    """Writes the person's row if it's missing or out of date, in the caller's transaction."""
    wanted = (person.email, person.display_name)
    row = conn.execute(select(users.c.email, users.c.display_name).where(users.c.id == person.id)).one_or_none()
    if row is None:
        conn.execute(insert(users).values(id=person.id, email=person.email, display_name=person.display_name))
    elif tuple(row) != wanted:
        conn.execute(
            update(users).where(users.c.id == person.id).values(email=person.email, display_name=person.display_name)
        )


def signed_in(person: Annotated[auth.Person, Depends(auth.person_from_token)]) -> auth.Person:
    """The person whose token came with this request, with their row written if it needs to be."""
    if not is_remembered(person):
        with db.writing() as conn:
            remember(conn, person)
        # Only once the row is committed, so a write that's rolled back is tried again.
        with _remembered_lock:
            _remembered[person.id] = (person.email, person.display_name)
    return person


SignedIn = Annotated[auth.Person, Depends(signed_in)]

router = APIRouter()


class Me(BaseModel):
    id: str
    name: str
    email: str
    initials: str


@router.get("/me")
def me(person: SignedIn) -> Me:
    return Me(
        id=person.id,
        name=name_of(person.display_name, person.email),
        email=person.email,
        initials=initials(person.display_name, person.email),
    )
