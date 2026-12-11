"""Deal values up to $1 trillion, as the API accepts.

Postgres stores INTEGER in 32 bits, so a deal over $2,147,483,647 couldn't be
saved there. SQLite's integers are 64 bits already, and only the declared type
changes, which SQLite makes by rebuilding the table.

Revision ID: 0004
Revises: 0003
"""

import sqlalchemy as sa
from alembic import op

from accountable import db

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None

KEEP_IDS = {"sqlite_autoincrement": True}


def change_value(to: sa.types.TypeEngine, came_from: sa.types.TypeEngine) -> None:
    with (
        db.keeping_id_counters(op.get_bind(), ["deals"]),
        op.batch_alter_table("deals", table_kwargs=KEEP_IDS) as batch_op,
    ):
        batch_op.alter_column("value", type_=to, existing_type=came_from, existing_nullable=False)


def upgrade() -> None:
    change_value(sa.BigInteger(), sa.Integer())


def downgrade() -> None:
    change_value(sa.Integer(), sa.BigInteger())
