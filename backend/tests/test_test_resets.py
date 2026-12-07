from fastapi.testclient import TestClient
from sqlalchemy import func, select

from backend import config
from backend.db import deals
from backend.main import create_app

API = "/api/v1"


def test_absent_without_test_mode(client):
    """[X4] [API] the reset route doesn't exist without test mode"""
    assert client.post(f"{API}/test_resets").status_code == 404


def test_reloads_sample_data(db_path):
    """[X4] [G3] with test mode, the reset reloads the sample data and is left out of the OpenAPI document"""
    app = create_app(db_path, test_mode=True)
    with TestClient(app, base_url="http://localhost") as client:
        client.post(f"{API}/organizations", json={"name": "Extra"})
        assert client.post(f"{API}/test_resets").status_code == 204
        names = [o["name"] for o in client.get(f"{API}/organizations?limit=100").json()["data"]]
        assert "Extra" not in names and len(names) == 12
        assert "/test_resets" not in client.get(f"{API}/openapi.json").json()["paths"]
    with app.state.engine.connect() as conn:
        assert conn.execute(select(func.count()).select_from(deals)).scalar() == 35
    app.state.engine.dispose()


def test_refuses_default_path(db_path, monkeypatch):
    """[X4] the reset refuses to run on the default database"""
    app = create_app(db_path, test_mode=True, seed_new=False)
    monkeypatch.setattr(config, "DEFAULT_DB_PATH", db_path)
    with TestClient(app, base_url="http://localhost") as client:
        response = client.post(f"{API}/test_resets")
    assert response.status_code == 403
    app.state.engine.dispose()
