"""Replace everything with the sample data in one transaction. Used by the seed command,
the first start of a new database, and the test-only reset."""

from datetime import date

from sqlalchemy import Connection, delete, insert

from ..db import activities, contacts, deals, organizations


def load_sample_data(conn: Connection, today: date) -> None:
    from ..seed import build

    data = build(today)
    for table in (activities, deals, contacts, organizations):
        conn.execute(delete(table))
    for table, key in ((organizations, "organizations"), (contacts, "contacts"), (deals, "deals"), (activities, "activities")):
        if data[key]:
            conn.execute(insert(table), data[key])
