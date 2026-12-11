import io
from contextlib import nullcontext

import pytest
from sqlalchemy import func, select

from accountable import auth, cli, db, users
from accountable.crm.tables import activities, contacts, deals, organizations, stage_changes


def counts() -> dict[str, int]:
    with db.reading() as conn:
        return {
            table.name: conn.execute(select(func.count()).select_from(table)).scalar_one()
            for table in (organizations, contacts, deals, activities, stage_changes)
        }


def answer(monkeypatch, text: str) -> None:
    monkeypatch.setattr("sys.stdin", io.StringIO(text))


@pytest.fixture
def with_records(make):
    organization = make.organization()
    contact = make.contact(organization_id=organization)
    deal = make.deal(organization_id=organization, main_contact_id=contact)
    make.activity(deal_id=deal)


EMPTY = {"organizations": 0, "contacts": 0, "deals": 0, "activities": 0, "stage_changes": 0}


@pytest.mark.parametrize("command", ["seed", "empty"])
def test_shows_what_will_be_lost_and_needs_yes(with_records, monkeypatch, capsys, command):
    answer(monkeypatch, "yes\n")
    assert cli.main([command]) == 0
    output = capsys.readouterr().out
    assert "1 organization, 1 contact, 1 deal, 1 activity" in output
    assert "can't be undone" in output


def test_counts_read_naturally_when_there_are_several(make, monkeypatch, capsys):
    make.organization()
    make.organization()
    answer(monkeypatch, "no\n")
    cli.main(["empty"])
    assert "2 organizations, 0 contacts, 0 deals, 0 activities" in capsys.readouterr().out


def test_seed_replaces_everything_with_the_sample_data(with_records, monkeypatch):
    answer(monkeypatch, "yes\n")
    cli.main(["seed"])
    after = counts()
    assert (after["organizations"], after["contacts"], after["deals"], after["activities"]) == (24, 75, 80, 300)


def test_empty_removes_every_record(with_records, monkeypatch):
    answer(monkeypatch, "yes\n")
    cli.main(["empty"])
    assert counts() == EMPTY


@pytest.mark.parametrize("command", ["seed", "empty"])
@pytest.mark.parametrize("reply", ["no\n", "y\n", "\n", "YESS\n"])
def test_any_other_answer_wipes_nothing(with_records, monkeypatch, command, reply):
    before = counts()
    answer(monkeypatch, reply)
    assert cli.main([command]) == 1
    assert counts() == before


@pytest.mark.parametrize("command", ["seed", "empty"])
def test_nobody_at_the_keyboard_wipes_nothing(with_records, monkeypatch, capsys, command):
    before = counts()
    answer(monkeypatch, "")
    assert cli.main([command]) == 1
    assert counts() == before
    assert "nothing was changed" in capsys.readouterr().out.lower()


def test_yes_flag_skips_the_question(with_records, monkeypatch):
    def no_question(*_args):
        raise AssertionError("asked a question")

    monkeypatch.setattr("builtins.input", no_question)
    assert cli.main(["empty", "--yes"]) == 0
    assert counts() == EMPTY


@pytest.mark.parametrize("command", ["seed", "empty"])
def test_a_record_added_while_deciding_is_shown_and_asked_about_again(with_records, make, monkeypatch, capsys, command):
    replies = iter(["yes", "no"])

    def a_teammate_adds_one_while_we_decide(_prompt):
        reply = next(replies)
        if reply == "yes":
            make.organization(name="Added while deciding")
        return reply

    monkeypatch.setattr("builtins.input", a_teammate_adds_one_while_we_decide)
    assert cli.main([command]) == 1
    output = capsys.readouterr().out
    assert "1 organization, 1 contact" in output
    assert "Someone changed the records while you were deciding" in output
    assert "2 organizations, 1 contact" in output
    assert counts()["organizations"] == 2  # Still there: the second answer was no.


def test_a_record_added_while_deciding_is_wiped_only_after_a_second_yes(with_records, make, monkeypatch):
    replies = iter(["yes", "yes"])
    added = []

    def a_teammate_adds_one_while_we_decide(_prompt):
        if not added:
            added.append(make.organization(name="Added while deciding"))
        return next(replies)

    monkeypatch.setattr("builtins.input", a_teammate_adds_one_while_we_decide)
    assert cli.main(["empty"]) == 0
    assert counts() == EMPTY


@pytest.mark.parametrize("command", ["seed", "empty"])
def test_works_with_the_apps_connection_open(with_records, command):
    with db.engine().connect() as appconnection:
        appconnection.execute(select(organizations)).all()
        assert cli.main([command, "--yes"]) == 0


def test_leaves_the_file_and_tables_in_place(with_records, database):
    before = database.stat().st_ino
    cli.main(["empty", "--yes"])
    assert database.stat().st_ino == before
    assert counts() == EMPTY


def test_seed_before_the_first_start_builds_the_database(tmp_path, monkeypatch, capsys):
    path = tmp_path / "first.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    db.dispose()
    assert cli.main(["seed"]) == 0
    assert counts()["deals"] == 80
    assert "Sample data added" in capsys.readouterr().out
    db.dispose()


def test_empty_before_the_first_start_leaves_an_empty_database(tmp_path, monkeypatch):
    path = tmp_path / "first.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    db.dispose()
    assert cli.main(["empty"]) == 0
    assert path.exists()
    assert counts() == EMPTY
    db.dispose()


def test_names_the_file_before_asking(with_records, database, monkeypatch, capsys):
    answer(monkeypatch, "no\n")
    cli.main(["empty"])
    output = capsys.readouterr().out
    assert f"This is {database}." in output
    assert "whole team" not in output


def test_on_postgres_names_the_host_and_database_and_says_its_the_teams(monkeypatch, capsys):
    """Stops at the question, so nothing reaches Postgres but what's faked here."""
    monkeypatch.setenv("DATABASE_URL", "postgresql://postgres.abcd:s3cret@db.example.supabase.com:5432/postgres")
    monkeypatch.setattr(db, "prepare_database", lambda _fill: False)
    monkeypatch.setattr(cli, "_counts", lambda _conn: {"organizations": 1, "contacts": 0, "deals": 0, "activities": 0})
    monkeypatch.setattr(db, "reading", lambda: nullcontext(None))
    answer(monkeypatch, "no\n")

    assert cli.main(["seed"]) == 1

    output = capsys.readouterr().out
    assert "This is the database postgres on db.example.supabase.com." in output
    assert "It holds the whole team's data." in output
    assert "s3cret" not in output


def test_local_uses_the_file_whatever_database_url_says(with_records, database, monkeypatch, capsys):
    monkeypatch.setenv("DATABASE_URL", "postgresql://someone:pw@db.example/postgres")
    answer(monkeypatch, "yes\n")
    assert cli.main(["empty", "--local"]) == 0
    assert f"This is {database}." in capsys.readouterr().out
    assert counts() == EMPTY


@pytest.mark.parametrize("command", ["seed", "empty"])
def test_nobody_is_removed_from_the_users_table(with_records, command):
    with db.writing() as conn:
        users.remember(conn, auth.Person(id="alex-id", email="alex@accountable.test", display_name=None))
    cli.main([command, "--yes"])
    with db.reading() as conn:
        assert conn.execute(select(func.count()).select_from(users.users)).scalar_one() == 1
