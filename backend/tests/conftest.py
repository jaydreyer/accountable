"""A temporary database per test, a pinned clock, a TestClient and record builders."""

import itertools
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend import clock, config
from backend.main import create_app

TODAY = date(2026, 12, 6)
START = datetime(2026, 12, 6, 15, 0, tzinfo=timezone.utc)


@pytest.fixture(autouse=True)
def pinned_clock(monkeypatch):
    """Today is Dec 6, 2026. Each call to now() moves on one second, so order is predictable."""
    ticks = itertools.count()
    monkeypatch.setattr(clock, "today", lambda: TODAY)
    monkeypatch.setattr(clock, "now", lambda: START + timedelta(seconds=next(ticks)))


@pytest.fixture
def db_path(tmp_path, monkeypatch) -> Path:
    path = tmp_path / "test.db"
    if config.is_default_db_path(path):
        pytest.fail("Tests must never use the default database")
    monkeypatch.setenv("ACCOUNTABLE_DB_PATH", str(path))
    return path


@pytest.fixture
def app(db_path):
    application = create_app(db_path, test_mode=False, seed_new=False)
    yield application
    application.state.engine.dispose()


@pytest.fixture
def client(app):
    with TestClient(app, base_url="http://localhost", raise_server_exceptions=False) as test_client:
        yield test_client


@pytest.fixture
def engine(app):
    return app.state.engine


API = "/api/v1"


class Builders:
    def __init__(self, client: TestClient):
        self.client = client
        self.n = itertools.count(1)

    def _post(self, path, body):
        response = self.client.post(f"{API}{path}", json=body)
        assert response.status_code == 201, response.text
        return response.json()

    def org(self, **fields):
        return self._post("/organizations", {"name": f"Org {next(self.n)}", **fields})

    def contact(self, org=None, **fields):
        org = org or self.org()
        body = {"first_name": "Pat", "last_name": f"Lee{next(self.n)}", "organization_id": org["id"], **fields}
        return self._post("/contacts", body)

    def deal(self, org=None, contact=None, **fields):
        if org is None and contact is not None:
            org = {"id": contact["organization_id"]}
        org = org or self.org()
        contact = contact or self.contact(org)
        body = {
            "name": f"Deal {next(self.n)}",
            "organization_id": org["id"],
            "main_contact_id": contact["id"],
            "value": {"amount": 1_000_000, "currency": "USD"},
            "close_date": "2027-01-15",
            **fields,
        }
        return self._post("/deals", body)

    def activity(self, **fields):
        return self._post("/activities", {"type": "note", "description": "A note", **fields})

    def patch(self, path, body):
        response = self.client.patch(f"{API}{path}", json=body)
        assert response.status_code == 200, response.text
        return response.json()

    def get(self, path):
        response = self.client.get(f"{API}{path}")
        assert response.status_code == 200, response.text
        return response.json()


@pytest.fixture
def make(client) -> Builders:
    return Builders(client)
