import os
import sqlite3
from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path
from typing import cast

import pytest
from sqlalchemy import Connection, event, func, insert, select
from sqlalchemy.dialects import postgresql
from sqlalchemy.schema import CreateTable

from accountable import db
from accountable.crm.tables import contacts, deals, organizations


def count(table) -> int:
    with db.reading() as conn:
        return conn.execute(select(func.count()).select_from(table)).scalar_one()


def add_one(conn) -> None:
    conn.execute(insert(organizations).values(name="Filled"))


@pytest.fixture
def no_database(tmp_path, monkeypatch) -> Generator[Path]:
    path = tmp_path / "nested" / "folder" / "accountable.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    db.dispose()
    yield path
    db.dispose()


def restart() -> None:
    db.dispose()


def test_foreign_keys_are_on_for_every_connection(database):
    connections = [db.engine().connect() for _ in range(3)]
    try:
        for connection in connections:
            raw = connection.connection.driver_connection
            assert isinstance(raw, sqlite3.Connection)
            assert raw.getconfig(sqlite3.SQLITE_DBCONFIG_ENABLE_FKEY) is True
    finally:
        for connection in connections:
            connection.close()


def test_a_new_database_fills_itself(no_database):
    assert db.prepare_database(add_one) is True
    assert no_database.exists()
    assert count(organizations) == 1


def test_an_existing_database_is_not_filled(no_database):
    db.prepare_database(add_one)
    assert db.prepare_database(add_one) is False
    assert count(organizations) == 1


def test_an_emptied_database_stays_empty_after_a_restart(no_database):
    db.prepare_database(add_one)
    with db.writing() as conn:
        conn.execute(organizations.delete())

    restart()
    db.prepare_database(add_one)

    assert count(organizations) == 0


def test_an_interrupted_first_start_leaves_no_half_built_file(no_database):
    def fail(conn):
        add_one(conn)
        raise RuntimeError("stopped partway")

    with pytest.raises(RuntimeError):
        db.prepare_database(fail)

    assert not no_database.exists()
    assert list(no_database.parent.iterdir()) == []

    assert db.prepare_database(add_one) is True
    assert count(organizations) == 1


def test_a_leftover_building_file_is_replaced(no_database):
    no_database.parent.mkdir(parents=True)
    leftover = no_database.with_name("accountable.building.db")
    leftover.write_bytes(b"half a database")

    assert db.prepare_database(add_one) is True
    assert not leftover.exists()
    assert count(organizations) == 1


def test_the_default_path_does_not_depend_on_the_current_folder(tmp_path, monkeypatch):
    monkeypatch.delenv("ACCOUNTABLE_DB")
    first = db.database_path()
    monkeypatch.chdir(tmp_path)
    assert db.database_path() == first
    assert first == db.ROOT / "data" / "accountable.db"


def test_the_setting_overrides_the_default_path(tmp_path, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_DB", str(tmp_path / "other.db"))
    assert db.database_path() == (tmp_path / "other.db").resolve()


def test_data_survives_a_restart(no_database):
    db.prepare_database(lambda conn: None)
    with db.writing() as conn:
        conn.execute(insert(contacts).values(name="Sam Carter", status="lead"))

    restart()
    db.prepare_database(lambda conn: None)

    assert count(contacts) == 1


def test_writes_go_one_at_a_time(database):
    assert not db._write_lock.locked()
    with db.writing():
        assert db._write_lock.locked()
    assert not db._write_lock.locked()


def test_the_test_run_never_points_at_real_data():
    assert not Path(os.environ["ACCOUNTABLE_DB"]).resolve().is_relative_to((db.ROOT / "data").resolve())


# Postgres on Supabase. The tests never reach it, so these check what would be sent.


@pytest.mark.parametrize(
    "given",
    [
        "postgresql://postgres.abcd:secret@aws-0-us-east-1.pooler.supabase.com:5432/postgres",
        "postgres://postgres.abcd:secret@aws-0-us-east-1.pooler.supabase.com:5432/postgres",
    ],
)
def test_database_url_is_reached_with_psycopg(monkeypatch, given):
    monkeypatch.setenv("DATABASE_URL", given)
    url = db.database_url()
    assert url is not None
    assert url.drivername == "postgresql+psycopg"
    assert (url.host, url.port, url.database, url.password) == (
        "aws-0-us-east-1.pooler.supabase.com",
        5432,
        "postgres",
        "secret",
    )
    assert db.on_postgres()


def test_the_description_names_host_and_database_but_never_the_password(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://postgres.abcd:s3cret-pw@db.example.supabase.com:5432/postgres")
    described = db.description()
    assert described == "the database postgres on db.example.supabase.com"
    assert "s3cret" not in described


@pytest.mark.parametrize("value", [None, "", "   "])
def test_sqlite_is_used_without_database_url(database, monkeypatch, value):
    if value is None:
        monkeypatch.delenv("DATABASE_URL", raising=False)
    else:
        monkeypatch.setenv("DATABASE_URL", value)
    assert db.database_url() is None
    assert not db.on_postgres()
    assert db.description() == str(database)
    assert db.engine().dialect.name == "sqlite"


def test_the_engine_uses_postgres_when_database_url_is_set(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://someone:pw@db.example/postgres")
    db.dispose()
    try:
        assert db.engine().dialect.name == "postgresql"
        assert db.engine().dialect.driver == "psycopg"
    finally:
        db.dispose()


def compiled(statement) -> str:
    return str(statement.compile(dialect=postgresql.dialect()))


def test_a_deal_value_up_to_a_trillion_fits_on_postgres():
    # INTEGER is 32 bits on Postgres, and the API accepts values up to $1 trillion.
    assert "value BIGINT NOT NULL" in compiled(CreateTable(deals))


def test_row_level_security_names_each_table_on_postgres():
    assert compiled(db.row_level_security("deals")) == 'ALTER TABLE "deals" ENABLE ROW LEVEL SECURITY'


class Recorder:
    """A connection that only notes what it's asked to run."""

    def __init__(self, dialect_name: str):
        self.dialect = type("Dialect", (), {"name": dialect_name})()
        self.sent: list[str] = []

    def execute(self, statement):
        self.sent.append(compiled(statement))


def test_row_level_security_goes_on_every_table_named_on_postgres():
    connection = Recorder("postgresql")
    db.enable_row_level_security(cast(Connection, connection), ["users", "deals"])
    assert connection.sent == [
        'ALTER TABLE "users" ENABLE ROW LEVEL SECURITY',
        'ALTER TABLE "deals" ENABLE ROW LEVEL SECURITY',
    ]


def test_row_level_security_does_nothing_on_sqlite():
    connection = Recorder("sqlite")
    db.enable_row_level_security(cast(Connection, connection), ["users", "deals"])
    assert connection.sent == []


def test_every_write_on_postgres_first_takes_the_advisory_lock(monkeypatch):
    connection = Recorder("postgresql")

    class Engine:
        @contextmanager
        def begin(self):
            yield connection

    monkeypatch.setattr(db, "engine", lambda: Engine())
    with db.writing():
        pass
    assert len(connection.sent) == 1
    assert connection.sent[0].startswith("SELECT pg_advisory_xact_lock(")
    assert list(db.write_lock().compile(dialect=postgresql.dialect()).params.values()) == [db.WRITE_LOCK_ID]


def test_writes_on_sqlite_take_no_advisory_lock(database):
    sent: list[str] = []
    event.listen(db.engine(), "before_cursor_execute", lambda _c, _cur, statement, *_a: sent.append(statement))
    with db.writing() as conn:
        conn.execute(insert(organizations).values(name="Filled"))
    assert not [statement for statement in sent if "advisory" in statement]


def test_a_new_postgres_database_is_migrated_and_filled_in_one_transaction(monkeypatch):
    """Without a real Postgres, this checks the order of what's done on one connection."""
    steps: list[str] = []
    connection = Recorder("postgresql")

    class Engine:
        @contextmanager
        def begin(self):
            steps.append("begin")
            yield connection
            steps.append("commit")

    class Inspector:
        def __init__(self, found: bool):
            self.found = found

        def has_table(self, name):
            steps.append(f"has {name}")
            return self.found

    for found, filled in ((False, True), (True, False)):
        steps.clear()
        monkeypatch.setenv("DATABASE_URL", "postgresql://someone:pw@db.example/postgres")
        monkeypatch.setattr(db, "engine", lambda: Engine())
        monkeypatch.setattr(db, "inspect", lambda _conn, found=found: Inspector(found))
        monkeypatch.setattr(db, "_migrate", lambda _conn: steps.append("migrate"))

        assert db.prepare_database(lambda _conn: steps.append("fill")) is filled

        expected = ["begin", "has alembic_version", "migrate", *(["fill"] if filled else []), "commit"]
        assert steps == expected
        assert connection.sent[-1].startswith("SELECT pg_advisory_xact_lock")
