"""How the database is stored. SQLite- and Postgres-specific code stays in this file.

With DATABASE_URL set, the data is in Postgres on Supabase. Without it, it's in a
SQLite file, data/accountable.db unless ACCOUNTABLE_DB names another.
"""

import os
import sqlite3
import threading
from collections.abc import Callable, Generator
from contextlib import contextmanager
from datetime import UTC, date, datetime
from pathlib import Path
from typing import TypedDict

from alembic import command
from alembic.config import Config
from sqlalchemy import (
    DDL,
    URL,
    Connection,
    Engine,
    MetaData,
    Select,
    column,
    create_engine,
    event,
    func,
    insert,
    inspect,
    make_url,
    select,
    table,
    update,
)

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_PATH = ROOT / "data" / "accountable.db"
MIGRATIONS = Path(__file__).parent / "migrations"

metadata = MetaData(
    naming_convention={
        "ix": "ix_%(table_name)s_%(column_0_N_name)s",
        "ck": "ck_%(table_name)s_%(constraint_name)s",
        "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
        "pk": "pk_%(table_name)s",
    }
)


class TableOptions(TypedDict):
    sqlite_autoincrement: bool


# Every table gets these. SQLite would otherwise give the newest record's id to
# the next one after a delete, so an old address could open a different record.
TABLE_OPTIONS: TableOptions = {"sqlite_autoincrement": True}

# FastAPI runs requests on separate threads, and renumbering a column reads it
# before writing it, so all writes go one at a time.
_write_lock = threading.Lock()

# On Postgres, writes from every server, such as Render and someone's npm start,
# also go one at a time. Any fixed number names the lock: this one spells "acct".
WRITE_LOCK_ID = 0x61636374
_engine: Engine | None = None


def utc_now() -> datetime:
    """The time in UTC, with no zone attached, which is how SQLite stores it."""
    return datetime.now(UTC).replace(tzinfo=None)


def local_today() -> date:
    return date.today()


def database_path() -> Path:
    return Path(os.environ.get("ACCOUNTABLE_DB") or DEFAULT_PATH).resolve()


def database_url() -> URL | None:
    """The Postgres database in DATABASE_URL, reached with psycopg, or None for the SQLite file."""
    given = os.environ.get("DATABASE_URL", "").strip()
    if not given:
        return None
    return make_url(given).set(drivername="postgresql+psycopg")


def description() -> str:
    """Names the database by its host and database name, never its password."""
    url = database_url()
    if url is None:
        return str(database_path())
    return f"the database {url.database} on {url.host}"


def on_postgres() -> bool:
    return database_url() is not None


def _make_engine(path: Path, *, foreign_keys: bool = True, **connect_args: object) -> Engine:
    made = create_engine(URL.create("sqlite", database=str(path)), connect_args={"timeout": 30, **connect_args})

    @event.listens_for(made, "connect")
    def set_foreign_keys(connection: sqlite3.Connection, _record: object) -> None:
        connection.setconfig(sqlite3.SQLITE_DBCONFIG_ENABLE_FKEY, foreign_keys)

    return made


def engine() -> Engine:
    global _engine
    if _engine is None:
        url = database_url()
        # Supabase's pooler closes idle connections, so each is checked before use.
        _engine = _make_engine(database_path()) if url is None else create_engine(url, pool_pre_ping=True)
    return _engine


def dispose() -> None:
    """Close every connection, so the next use opens the current database path."""
    global _engine
    if _engine is not None:
        _engine.dispose()
        _engine = None


@contextmanager
def reading() -> Generator[Connection]:
    with engine().connect() as connection:
        yield connection


def write_lock() -> Select:
    """Held until the transaction ends, so one that stops partway can't leave it behind."""
    return select(func.pg_advisory_xact_lock(WRITE_LOCK_ID))


def _take_write_lock(connection: Connection) -> None:
    if connection.dialect.name == "postgresql":
        connection.execute(write_lock())


@contextmanager
def writing() -> Generator[Connection]:
    """One transaction, with every other write waiting for it."""
    with _write_lock, engine().begin() as connection:
        _take_write_lock(connection)
        yield connection


def row_level_security(table_name: str) -> DDL:
    """Row level security with no policies, so Supabase's Data API can read and change nothing.

    SQLAlchemy has no construct for this, so it's the one SQL statement written by
    hand, agreed with the project owner. Table names are this project's own.
    """
    return DDL(f'ALTER TABLE "{table_name}" ENABLE ROW LEVEL SECURITY')


def enable_row_level_security(connection: Connection, table_names: list[str]) -> None:
    """Does nothing on SQLite, which has no Data API in front of it."""
    if connection.dialect.name != "postgresql":
        return
    for name in table_names:
        connection.execute(row_level_security(name))


# Where SQLite keeps the highest id each AUTOINCREMENT table has ever given out.
_sqlite_sequence = table("sqlite_sequence", column("name"), column("seq"))


@contextmanager
def keeping_id_counters(connection: Connection, table_names: list[str]) -> Generator[None]:
    """Keeps each table's highest id ever given out across a SQLite table rebuild.

    A rebuild copies the rows into a new table, whose counter then starts from the
    highest id still there, so the id of a record deleted before it would be given
    out again. Postgres never rebuilds a table, so there this does nothing.
    """
    if connection.dialect.name != "sqlite":
        yield
        return
    names = _sqlite_sequence.c.name
    rows = connection.execute(select(names, _sqlite_sequence.c.seq).where(names.in_(table_names)))
    saved = {row.name: row.seq for row in rows}
    yield
    for name, highest in saved.items():
        current = connection.execute(select(_sqlite_sequence.c.seq).where(names == name)).scalar_one_or_none()
        if current is None:
            connection.execute(insert(_sqlite_sequence).values(name=name, seq=highest))
        elif current < highest:
            connection.execute(update(_sqlite_sequence).where(names == name).values(seq=highest))


def _migrate(connection: Connection, revision: str = "head") -> None:
    config = Config()
    config.set_main_option("script_location", str(MIGRATIONS).replace("%", "%%"))
    config.attributes["connection"] = connection
    command.upgrade(config, revision)


def _upgrade(path: Path, revision: str = "head") -> None:
    """Runs the migrations in one transaction, so one that stops partway changes nothing.

    SQLite makes most table changes by rebuilding the table. Foreign keys stay off
    meanwhile, because dropping the old table with them on would run its delete
    rules, blanking links and deleting activities. Autocommit off is what puts
    those table changes inside the transaction.
    """
    migrating = _make_engine(path, foreign_keys=False, autocommit=False)
    try:
        with migrating.begin() as connection:
            _migrate(connection, revision)
    finally:
        migrating.dispose()


def _prepare_postgres(fill_new: Callable[[Connection], None]) -> bool:
    """New means Accountable's tables aren't there yet. Postgres changes tables inside a
    transaction, so the migrations and sample data run in one, and a first start that's
    interrupted leaves nothing behind. The write lock stops two servers starting at once
    from both filling it.
    """
    with engine().begin() as connection:
        _take_write_lock(connection)
        new = not inspect(connection).has_table("alembic_version")
        _migrate(connection)
        if new:
            fill_new(connection)
    return new


def prepare_database(fill_new: Callable[[Connection], None]) -> bool:
    """Bring the database up to date, building it first if it's new.

    "New" means the file isn't there, so an emptied database stays empty. A new
    one is built under a temporary name and renamed once it's finished, so a
    first start that's interrupted leaves nothing that looks like a database.

    Returns True if the database was just built.
    """
    if on_postgres():
        return _prepare_postgres(fill_new)

    path = database_path()
    path.parent.mkdir(parents=True, exist_ok=True)

    if path.exists():
        _upgrade(path)
        return False

    building = path.with_name(f"{path.stem}.building{path.suffix}")
    building.unlink(missing_ok=True)
    building.with_name(f"{building.name}-journal").unlink(missing_ok=True)

    target = _make_engine(building)
    try:
        _upgrade(building)
        with target.begin() as connection:
            fill_new(connection)
    except BaseException:
        target.dispose()
        building.unlink(missing_ok=True)
        raise
    target.dispose()
    os.replace(building, path)
    return True
