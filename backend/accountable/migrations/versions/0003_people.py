"""People: who added and last changed each record, and row level security on Postgres.

The users table holds everyone who has signed in. Records already in the database
get blank created_by and updated_by, so they show "Sample data".

On Postgres, row level security goes on every table with no policies, so
Supabase's Data API, which anyone with the publishable key can reach, can read and
change nothing. The backend's own connection owns the tables, so it isn't affected.

Revision ID: 0003
Revises: 0002
"""

import sqlalchemy as sa
from alembic import op

from accountable import db

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

RECORDS = ["organizations", "contacts", "deals", "activities"]
EVERY_TABLE = [*RECORDS, "stage_changes", "users", "alembic_version"]
# SQLite rebuilds each table to add a foreign key, and would otherwise drop the
# setting that stops it reusing ids. keeping_id_counters keeps the highest id each
# has given out, which the rebuild would otherwise forget.
KEEP_IDS = {"sqlite_autoincrement": True}


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("email", sa.Text(), nullable=False),
        sa.Column("display_name", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_users")),
        **KEEP_IDS,
    )
    with db.keeping_id_counters(op.get_bind(), RECORDS):
        for table in RECORDS:
            with op.batch_alter_table(table, table_kwargs=KEEP_IDS) as batch_op:
                for column in ("created_by", "updated_by"):
                    batch_op.add_column(sa.Column(column, sa.Text(), nullable=True))
                    batch_op.create_foreign_key(batch_op.f(f"fk_{table}_{column}_users"), "users", [column], ["id"])
                    batch_op.create_index(batch_op.f(f"ix_{table}_{column}"), [column], unique=False)
    db.enable_row_level_security(op.get_bind(), EVERY_TABLE)


def downgrade() -> None:
    with db.keeping_id_counters(op.get_bind(), RECORDS):
        for table in RECORDS:
            with op.batch_alter_table(table, table_kwargs=KEEP_IDS) as batch_op:
                for column in ("created_by", "updated_by"):
                    batch_op.drop_index(batch_op.f(f"ix_{table}_{column}"))
                    batch_op.drop_constraint(batch_op.f(f"fk_{table}_{column}_users"), type_="foreignkey")
                    batch_op.drop_column(column)
    op.drop_table("users")
