"""Names and initials (U9), the users table being written only when it needs to be, and GET /api/me."""

from contextlib import contextmanager

import pytest
from sqlalchemy import event, select

from accountable import auth, db, users
from conftest import JORDAN, signed_in_as


@pytest.mark.parametrize(
    "display_name, email, name, letters",
    [
        ("Alex Rivera", "alex@accountable.test", "Alex Rivera", "AR"),
        ("  Alex   Rivera  ", "alex@accountable.test", "Alex   Rivera", "AR"),
        ("Mary Ann de la Cruz", "mary@example.com", "Mary Ann de la Cruz", "MC"),
        ("Cher", "cher@example.com", "Cher", "C"),
        ("zoë ortiz", "zoe@example.com", "zoë ortiz", "ZO"),
        (None, "jay.dreyer@example.com", "jay.dreyer@example.com", "JD"),
        (None, "sam@example.com", "sam@example.com", "S"),
        (None, "jordan@accountable.test", "jordan@accountable.test", "J"),
        (None, "mary-jane@example.com", "mary-jane@example.com", "MJ"),
        (None, "lee_kim@example.com", "lee_kim@example.com", "LK"),
        (None, "a.b-c@example.com", "a.b-c@example.com", "AB"),
        (None, "trailing.@example.com", "trailing.@example.com", "T"),
        ("", "sam@example.com", "sam@example.com", "S"),
        ("   ", "sam@example.com", "sam@example.com", "S"),
    ],
)
def test_names_and_initials(display_name, email, name, letters):
    assert users.name_of(display_name, email) == name
    assert users.initials(display_name, email) == letters


def test_nobody_has_no_name():
    assert users.name_or_none(None, None) is None


def rows() -> list[tuple]:
    with db.reading() as conn:
        return [
            tuple(row)
            for row in conn.execute(select(users.users.c.id, users.users.c.email, users.users.c.display_name))
        ]


def count_writes(engine) -> list[str]:
    writes: list[str] = []

    @event.listens_for(engine, "before_cursor_execute")
    def note(_conn, _cursor, statement, *_args):
        if statement.lstrip().upper().startswith(("INSERT", "UPDATE")):
            writes.append(statement)

    return writes


ALEX = auth.Person(id="alex-id", email="alex@accountable.test", display_name="Alex Rivera")


def remember(person: auth.Person) -> None:
    users.signed_in(person)


def test_remember_writes_a_new_person(database):
    remember(ALEX)
    assert rows() == [("alex-id", "alex@accountable.test", "Alex Rivera")]


def test_remember_writes_nothing_when_nothing_changed(database):
    remember(ALEX)
    writes = count_writes(db.engine())
    remember(ALEX)
    remember(ALEX)
    assert writes == []


def test_remember_writes_nothing_for_a_row_already_up_to_date(database):
    remember(ALEX)
    users.forget_everyone()  # As after a restart.
    writes = count_writes(db.engine())
    remember(ALEX)
    assert writes == []
    assert rows() == [("alex-id", "alex@accountable.test", "Alex Rivera")]


@pytest.mark.parametrize(
    "changed",
    [
        auth.Person(id="alex-id", email="alex@accountable.test", display_name="Alex R. Rivera"),
        auth.Person(id="alex-id", email="alex.rivera@accountable.test", display_name="Alex Rivera"),
        auth.Person(id="alex-id", email="alex@accountable.test", display_name=None),
    ],
)
def test_remember_updates_a_changed_name_or_email(database, changed):
    remember(ALEX)
    remember(changed)
    assert rows() == [(changed.id, changed.email, changed.display_name)]


def test_a_write_that_fails_to_commit_is_tried_again(database, monkeypatch):
    real = db.writing
    failed = []

    @contextmanager
    def fails_the_first_time():
        with real() as conn:
            yield conn
            if not failed:
                failed.append(1)
                raise RuntimeError("the commit failed")

    monkeypatch.setattr(db, "writing", fails_the_first_time)
    with pytest.raises(RuntimeError):
        remember(ALEX)
    assert rows() == []

    remember(ALEX)
    assert rows() == [("alex-id", "alex@accountable.test", "Alex Rivera")]


def test_a_request_records_the_person(api):
    api.get("/api/meta", headers=signed_in_as(JORDAN))
    assert rows() == [("jordan-id", "jordan@accountable.test", None)]


def test_me_gives_the_name_email_and_initials(api):
    assert api.get("/api/me").json() == {
        "id": "alex-id",
        "name": "Alex Rivera",
        "email": "alex@accountable.test",
        "initials": "AR",
    }


def test_me_falls_back_to_the_email(api):
    assert api.get("/api/me", headers=signed_in_as(JORDAN)).json() == {
        "id": "jordan-id",
        "name": "jordan@accountable.test",
        "email": "jordan@accountable.test",
        "initials": "J",
    }
