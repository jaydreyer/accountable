"""The seed and empty commands, run as `python -m accountable.cli seed` or `empty`.

Both delete rows inside one transaction and leave the file and tables in place,
which is why they're safe with the app running and why an emptied database isn't
treated as new. Neither removes anyone from the users table.

They work on the Postgres database in DATABASE_URL, or on the SQLite file with
--local, and name the database before asking.
"""

import argparse
import os
import sys
from datetime import date

from sqlalchemy import Connection, delete, func, select

from accountable import db
from accountable.crm import sample_data
from accountable.crm.tables import activities, contacts, deals, organizations, stage_changes


def fill_sample(conn: Connection) -> None:
    sample_data.fill(conn, date.today())


def _nothing(_conn: Connection) -> None:
    pass


def _counts(conn: Connection) -> dict[str, int]:
    return {
        "organizations": conn.execute(select(func.count()).select_from(organizations)).scalar_one(),
        "contacts": conn.execute(select(func.count()).select_from(contacts)).scalar_one(),
        "deals": conn.execute(select(func.count()).select_from(deals)).scalar_one(),
        "activities": conn.execute(select(func.count()).select_from(activities)).scalar_one(),
    }


def _plural(count: int, name: str) -> str:
    if count == 1:
        return f"1 {name[:-3]}y" if name.endswith("ies") else f"1 {name[:-1]}"
    return f"{count} {name}"


def _wipe(conn: Connection) -> None:
    for table in (activities, stage_changes, deals, contacts, organizations):
        conn.execute(delete(table))


def _confirmed() -> bool:
    try:
        return input("Type yes to go ahead: ").strip().lower() == "yes"
    except EOFError:
        print("\nNobody answered.")
        return False


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="accountable.cli")
    parser.add_argument("command", choices=["seed", "empty"])
    parser.add_argument("--yes", action="store_true", help="skip the question")
    parser.add_argument("--local", action="store_true", help="use data/accountable.db, whatever .env holds")
    options = parser.parse_args(arguments)
    seeding = options.command == "seed"
    if options.local:
        os.environ.pop("DATABASE_URL", None)
        db.dispose()

    built = db.prepare_database(fill_sample if seeding else _nothing)
    if built:
        print("Sample data added." if seeding else "Database emptied.")
        return 0

    while True:
        with db.reading() as conn:
            shown = _counts(conn)
        _show(shown, seeding)
        # The question is asked outside the transaction, so nobody else's writes wait on it.
        if not options.yes and not _confirmed():
            print("Nothing was changed.")
            return 1
        if _wipe_if_unchanged(shown, seeding):
            break
        print("Someone changed the records while you were deciding, so nothing was changed yet.")

    print("Sample data restored." if seeding else "Database emptied.")
    return 0


def _show(counts: dict[str, int], seeding: bool) -> None:
    outcome = "replaced with the sample data" if seeding else "removed for good"
    lost = ", ".join(_plural(count, name) for name, count in counts.items())
    print(f"This is {db.description()}.")
    if db.on_postgres():
        print("It holds the whole team's data.")
    print(f"This will delete {lost}. They'll be {outcome}, and this can't be undone.")


def _wipe_if_unchanged(shown: dict[str, int], seeding: bool) -> bool:
    """Wipes only if the records are still those the person agreed to lose.

    The count is taken again under the write lock, so nothing can be added between
    the check and the wipe.
    """
    with db.writing() as conn:
        if _counts(conn) != shown:
            return False
        _wipe(conn)
        if seeding:
            fill_sample(conn)
    return True


if __name__ == "__main__":
    sys.exit(main())
