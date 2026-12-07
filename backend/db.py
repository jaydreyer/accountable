"""Database tables, the engine and the schema-version check (X5)."""

from pathlib import Path

from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Engine,
    Float,
    ForeignKey,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
    event,
    inspect,
    insert,
    select,
)

SCHEMA_VERSION = 1

metadata = MetaData()


def _timestamps():
    return [
        Column("created_at", DateTime, nullable=False),
        Column("updated_at", DateTime, nullable=False),
    ]


organizations = Table(
    "organizations",
    metadata,
    Column("id", String, primary_key=True),
    Column("name", String, nullable=False),
    Column("website", String),
    Column("industry", String),
    Column("notes", Text),
    *_timestamps(),
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", String, primary_key=True),
    Column("first_name", String, nullable=False),
    Column("last_name", String, nullable=False),
    Column("email", String),
    Column("phone", String),
    Column("job_title", String),
    Column("organization_id", String, ForeignKey("organizations.id"), nullable=False, index=True),
    Column("status", String, nullable=False),
    *_timestamps(),
)

deals = Table(
    "deals",
    metadata,
    Column("id", String, primary_key=True),
    Column("name", String, nullable=False),
    Column("organization_id", String, ForeignKey("organizations.id"), nullable=False, index=True),
    Column("main_contact_id", String, ForeignKey("contacts.id"), nullable=False, index=True),
    Column("stage", String, nullable=False),
    Column("value_cents", Integer, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date, nullable=False),
    Column("position", Float, nullable=False),
    Column("stage_changed_at", DateTime),
    *_timestamps(),
)

activities = Table(
    "activities",
    metadata,
    Column("id", String, primary_key=True),
    Column("type", String, nullable=False),
    Column("contact_id", String, ForeignKey("contacts.id"), index=True),
    Column("deal_id", String, ForeignKey("deals.id"), index=True),
    Column("description", Text, nullable=False),
    Column("occurred_at", DateTime, nullable=False),
    Column("follow_up_date", Date),
    Column("is_follow_up_done", Boolean, nullable=False, default=False),
    Column("from_stage", String),
    Column("to_stage", String),
    *_timestamps(),
)

app_meta = Table(
    "app_meta",
    metadata,
    Column("key", String, primary_key=True),
    Column("value", String, nullable=False),
)


class SchemaMismatchError(RuntimeError):
    """The database was made by a version of Accountable this one can't use."""


def make_engine(path: Path) -> Engine:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(f"sqlite:///{path}")

    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_connection, _record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.close()

    return engine


def check_schema(engine: Engine) -> bool:
    """Create the tables in a new database, or check an existing one's version.

    Returns True when the database was new (so it needs the sample data).
    Raises SchemaMismatchError with a plain message when the version differs.
    """
    existing = set(inspect(engine).get_table_names())
    if not existing:
        metadata.create_all(engine)
        with engine.begin() as conn:
            conn.execute(insert(app_meta).values(key="schema_version", value=str(SCHEMA_VERSION)))
        return True

    found = None
    if "app_meta" in existing:
        with engine.connect() as conn:
            found = conn.execute(
                select(app_meta.c.value).where(app_meta.c.key == "schema_version")
            ).scalar_one_or_none()
    if found != str(SCHEMA_VERSION):
        raise SchemaMismatchError(
            f"This database was made by a different version of Accountable "
            f"(schema version {found or 'unknown'}, this version uses {SCHEMA_VERSION}). "
            f"Run `npm run seed` to start again with the sample data. "
            f"It saves a copy of the current database to data/accountable.db.bak first."
        )
    return False


def reset_schema(engine: Engine) -> None:
    """Drop and recreate every table at the current version. Used by the seed command."""
    existing = MetaData()
    existing.reflect(engine)
    existing.drop_all(engine)
    metadata.create_all(engine)
    with engine.begin() as conn:
        conn.execute(insert(app_meta).values(key="schema_version", value=str(SCHEMA_VERSION)))
