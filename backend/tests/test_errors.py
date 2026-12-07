from fastapi import APIRouter

API = "/api/v1"


def test_our_error_shape(client):
    """[G6] [API] our errors use the error model and carry the request ID"""
    response = client.get(f"{API}/deals/deal_missing", headers={"X-Request-Id": "req_given"})
    body = response.json()
    assert set(body["error"]) == {"code", "message", "details", "request_id"}
    assert body["error"]["request_id"] == "req_given" == response.headers["X-Request-Id"]


def test_fastapi_validation_shape(client):
    """[G6] [API] FastAPI's own validation errors use the error model with the field named"""
    response = client.post(f"{API}/organizations", content=b"not json", headers={"Content-Type": "application/json"})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_failed"
    response = client.get(f"{API}/organizations?limit=abc")
    error = response.json()["error"]
    assert error["details"][0]["field"] == "limit"
    assert error["request_id"] == response.headers["X-Request-Id"]


def test_unexpected_error(app, client):
    """[G6] [API] an unexpected exception is a 500 internal_error with no stack trace"""
    api = next(r.app for r in app.routes if getattr(r, "path", "") == "/api/v1")
    router = APIRouter()

    @router.get("/boom")
    def boom():
        raise RuntimeError("secret detail in a stack trace")

    api.include_router(router)
    response = client.get(f"{API}/boom")
    assert response.status_code == 500
    body = response.json()
    assert body["error"]["code"] == "internal_error"
    assert "secret" not in response.text and "Traceback" not in response.text
    assert body["error"]["request_id"] == response.headers["X-Request-Id"]


def test_unknown_path(client):
    """[API] an unknown API path is a 404 in the error model"""
    response = client.get(f"{API}/widgets")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_other_hosts_refused(client):
    """[API] requests addressed to any host but localhost are refused, so DNS rebinding can't reach the data"""
    assert client.get(f"{API}/organizations").status_code == 200
    assert client.get(f"{API}/organizations", headers={"Host": "127.0.0.1:8000"}).status_code == 200
    for host in ("evil.example", "evil.example:8000", "localhost.evil.example"):
        assert client.get(f"{API}/organizations", headers={"Host": host}).status_code == 400
        assert client.get("/", headers={"Host": host}).status_code == 400
