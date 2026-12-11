from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Table,
    Text,
    column,
)
from sqlalchemy.engine.default import DefaultExecutionContext

from accountable.db import TABLE_OPTIONS, metadata, utc_now
from accountable.users import users


def _when_added(context: DefaultExecutionContext) -> datetime:
    """A new record was last changed when it was added, to the microsecond, so the frontend can tell
    whether it has changed since."""
    return context.get_current_parameters()["created_at"]


def _times() -> list[Column]:
    return [
        Column("created_at", DateTime, nullable=False, default=utc_now),
        Column("updated_at", DateTime, nullable=False, default=_when_added, onupdate=utc_now),
    ]


def _people() -> list[Column]:
    """Who added the record and who last changed it. Blank for records nobody added, such as the sample data."""
    return [
        Column("created_by", ForeignKey(users.c.id), index=True),
        Column("updated_by", ForeignKey(users.c.id), index=True),
    ]


organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", Text, nullable=False),
    Column("website", Text),
    Column("industry", Text),
    Column("notes", Text),
    *_times(),
    *_people(),
    **TABLE_OPTIONS,
)

# Required links are enforced by the API, not here, because deletes have to be
# able to blank them.
contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", Text, nullable=False),
    Column("email", Text),
    Column("phone", Text),
    Column("job_title", Text),
    Column("organization_id", ForeignKey("organizations.id", ondelete="SET NULL"), index=True),
    Column("status", Text, nullable=False, default="lead"),
    *_times(),
    *_people(),
    **TABLE_OPTIONS,
)

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", Text, nullable=False),
    Column("organization_id", ForeignKey("organizations.id", ondelete="SET NULL"), index=True),
    Column("main_contact_id", ForeignKey("contacts.id", ondelete="SET NULL"), index=True),
    Column("stage", Text, nullable=False),
    # Up to $1 trillion, past the 32 bits Postgres gives INTEGER.
    Column("value", BigInteger, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date, nullable=False),
    Column("position", Integer, nullable=False),
    *_times(),
    *_people(),
    Index("ix_deals_stage_position", "stage", "position"),
    **TABLE_OPTIONS,
)

activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("type", Text, nullable=False),
    Column("contact_id", ForeignKey("contacts.id", ondelete="CASCADE"), index=True),
    Column("deal_id", ForeignKey("deals.id", ondelete="CASCADE"), index=True),
    Column("description", Text, nullable=False),
    Column("occurred_at", DateTime, nullable=False, index=True),
    Column("follow_up_date", Date, index=True),
    Column("follow_up_done", Boolean, nullable=False, default=False),
    *_times(),
    *_people(),
    CheckConstraint(column("contact_id").is_(None) != column("deal_id").is_(None), name="one_parent"),
    **TABLE_OPTIONS,
)

stage_changes = Table(
    "stage_changes",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("deal_id", ForeignKey("deals.id", ondelete="CASCADE"), nullable=False, index=True),
    Column("from_stage", Text, nullable=False),
    Column("to_stage", Text, nullable=False),
    Column("changed_at", DateTime, nullable=False, index=True),
    Column("created_at", DateTime, nullable=False, default=utc_now),
    **TABLE_OPTIONS,
)
