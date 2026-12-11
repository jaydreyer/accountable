"""Shared pytest setup.

The guard below runs before anything else, so a wrong path stops the run before
a test can touch real data.
"""

import json
import os
import shutil
import time
from collections.abc import Generator
from contextlib import contextmanager
from datetime import date, datetime
from pathlib import Path
from typing import Any

import jwt
import jwt.algorithms
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from sqlalchemy import insert, select

PROJECT_ROOT = Path(__file__).resolve().parents[2]
REAL_DATA_FOLDER = PROJECT_ROOT / "data"

TODAY = date(2026, 10, 31)
NOW = datetime(2026, 10, 31, 15, 0, 0)

# Every test runs in under a second on the project owner's computer. CI runs on a
# machine 6 to 10 times slower, so there the limit is 5 seconds. GitHub sets CI.
ON_CI = os.environ.get("CI", "").lower() not in ("", "0", "false")
SLOWEST_TEST_SECONDS = 5.0 if ON_CI else 1.0

# The tests make their own keys and never reach Supabase or the test sign-in.
SUPABASE_URL = "http://auth.test"
KEY_ID = "test-key"
SIGNING_KEY = ec.generate_private_key(ec.SECP256R1())
PUBLISHED_KEYS = {
    "keys": [{**json.loads(jwt.algorithms.ECAlgorithm.to_jwk(SIGNING_KEY.public_key())), "kid": KEY_ID, "alg": "ES256"}]
}
ALEX = {"id": "alex-id", "email": "alex@accountable.test", "display_name": "Alex Rivera"}
JORDAN = {"id": "jordan-id", "email": "jordan@accountable.test", "display_name": None}


def _check_database_path() -> None:
    path = os.environ.get("ACCOUNTABLE_DB")
    if not path:
        pytest.exit("ACCOUNTABLE_DB isn't set. Run the tests with npm test.", returncode=2)
    if Path(path).resolve().is_relative_to(REAL_DATA_FOLDER.resolve()):
        pytest.exit(f"Refusing to run against {path}: that's where real data lives.", returncode=2)


_check_database_path()
os.environ.pop("DATABASE_URL", None)
os.environ["SUPABASE_URL"] = SUPABASE_URL

from accountable import auth, db, users  # noqa: E402
from accountable.crm import rules  # noqa: E402
from accountable.crm.tables import activities, contacts, deals, organizations  # noqa: E402


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    outcome = yield
    report = outcome.get_result()
    if report.passed and report.when in ("setup", "call") and report.duration >= SLOWEST_TEST_SECONDS:
        report.outcome = "failed"
        report.longrepr = f"The test's {report.when} took {report.duration:.2f}s. Every test must take under {SLOWEST_TEST_SECONDS:g}s."


def token(person: dict[str, Any] = ALEX, *, key=None, key_id: str = KEY_ID, **claims: Any) -> str:
    """A token shaped like Supabase's, signed with the test's key unless another is given."""
    now = int(time.time())
    metadata = {"display_name": person["display_name"]} if person["display_name"] else {}
    body = {
        "iss": f"{SUPABASE_URL}/auth/v1",
        "sub": person["id"],
        "aud": "authenticated",
        "role": "authenticated",
        "email": person["email"],
        "user_metadata": metadata,
        "iat": now,
        "exp": now + 3600,
        **claims,
    }
    return jwt.encode(body, key or SIGNING_KEY, algorithm="ES256", headers={"kid": key_id})


def signed_in_as(person: dict[str, Any] = ALEX) -> dict[str, str]:
    return {"Authorization": f"Bearer {token(person)}"}


@pytest.fixture(autouse=True)
def published_keys(monkeypatch) -> Generator[list[int]]:
    """Stands in for Supabase's published keys. Returns a list that grows with each fetch."""
    fetches: list[int] = []

    def fetch():
        fetches.append(1)
        return PUBLISHED_KEYS

    monkeypatch.setattr(auth, "_fetch_keys", fetch)
    auth.keys.clear()
    yield fetches
    auth.keys.clear()


@pytest.fixture(autouse=True)
def no_built_frontend(tmp_path, monkeypatch) -> None:
    """A frontend someone built with npm start mustn't change what the tests see."""
    from accountable import main

    monkeypatch.setattr(main, "FRONTEND", tmp_path / "no-built-frontend")


@contextmanager
def using_database(path: Path) -> Generator[None]:
    """Points the app at this file, for fixtures that outlive a single test."""
    with pytest.MonkeyPatch.context() as patch:
        patch.setenv("ACCOUNTABLE_DB", str(path))
        db.dispose()
        yield
        db.dispose()


@pytest.fixture(scope="session")
def migrated_file(tmp_path_factory) -> Path:
    """One database built from the migrations, which takes about 50ms. Tests copy it."""
    path = tmp_path_factory.mktemp("migrated") / "migrated.db"
    with using_database(path):
        db.prepare_database(lambda _conn: None)
    return path


@pytest.fixture
def database(migrated_file, tmp_path, monkeypatch) -> Generator[Path]:
    """A fresh, empty database in a folder of its own."""
    path = tmp_path / "test.db"
    shutil.copyfile(migrated_file, path)
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    db.dispose()
    users.forget_everyone()
    yield path
    db.dispose()
    users.forget_everyone()


class Make:
    """Puts records straight in the database, so a test can focus on one thing."""

    def organization(self, name: str = "Harbor & Pine", **values: Any) -> int:
        with db.writing() as conn:
            return conn.execute(
                insert(organizations).values(name=name, **values).returning(organizations.c.id)
            ).scalar_one()

    def contact(self, name: str = "Sam Carter", **values: Any) -> int:
        with db.writing() as conn:
            return conn.execute(insert(contacts).values(name=name, **values).returning(contacts.c.id)).scalar_one()

    def deal(self, name: str = "Annual support", **values: Any) -> int:
        row = {"stage": "new", "value": 10000, "close_date": date(2026, 12, 1), **values}
        with db.writing() as conn:
            return rules.add_deal(conn, {"name": name, **row}, today=TODAY, now=NOW)

    def activity(self, **values: Any) -> int:
        row = {"type": "note", "description": "Spoke to them", "occurred_at": NOW, **values}
        with db.writing() as conn:
            return conn.execute(insert(activities).values(**row).returning(activities.c.id)).scalar_one()


@pytest.fixture
def make(database) -> Make:
    return Make()


@pytest.fixture
def deal_row(database):
    def read(deal_id: int):
        with db.reading() as conn:
            return conn.execute(select(deals).where(deals.c.id == deal_id)).one()

    return read


@pytest.fixture
def contact_row(database):
    def read(contact_id: int):
        with db.reading() as conn:
            return conn.execute(select(contacts).where(contacts.c.id == contact_id)).one()

    return read


@pytest.fixture
def api(database) -> Generator[TestClient]:
    """The API on a fresh database, signed in as Alex Rivera, with today and now fixed."""
    from accountable.main import app

    app.dependency_overrides[db.local_today] = lambda: TODAY
    app.dependency_overrides[db.utc_now] = lambda: NOW
    yield TestClient(app, base_url="http://localhost", headers=signed_in_as(ALEX))
    app.dependency_overrides.clear()


@pytest.fixture
def signed_out(api) -> TestClient:
    """The same API, with no token."""
    from accountable.main import app

    return TestClient(app, base_url="http://localhost", raise_server_exceptions=False)
