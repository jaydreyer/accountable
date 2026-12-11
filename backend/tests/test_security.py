import base64
import hashlib

import pytest
from fastapi.testclient import TestClient

from accountable.main import app
from conftest import signed_in_as

LOCAL = "http://localhost"


def client(base_url: str = LOCAL) -> TestClient:
    return TestClient(app, base_url=base_url, headers=signed_in_as())


def test_local_hosts_are_accepted(database):
    assert client("http://localhost").get("/api/meta").status_code == 200
    assert client("http://127.0.0.1").get("/api/meta").status_code == 200


def test_a_wrong_host_is_refused():
    assert client("http://evil.example").get("/api/meta").status_code == 400


def test_a_non_json_body_is_refused():
    reply = client().post("/api/organizations", content="name=Acme", headers={"content-type": "text/plain"})
    assert reply.status_code == 415


def test_a_form_post_is_refused():
    reply = client().post("/api/organizations", data={"name": "Acme"})
    assert reply.status_code == 415


def test_no_cross_origin_headers_are_sent(database):
    reply = client().get("/api/meta", headers={"origin": "http://evil.example"})
    assert not [name for name in reply.headers if name.lower().startswith("access-control-")]


def test_a_javascript_website_is_refused(api):
    reply = api.post("/api/organizations", json={"name": "Acme", "website": "javascript:alert(1)"})
    assert reply.status_code == 422
    assert reply.json()["fields"]["website"]


@pytest.mark.parametrize(
    "website",
    [
        "javascript:alert(1)",
        "JaVaScRiPt:alert(1)",
        "  javascript:alert(1)",
        "vbscript:msgbox(1)",
        "data:text/html,<script>alert(1)</script>",
        "file:///etc/passwd",
        "mailto:sam@example.com",
    ],
)
def test_a_website_that_could_run_something_is_refused_when_adding_and_editing(api, make, website):
    assert api.post("/api/organizations", json={"name": "Acme", "website": website}).status_code == 422
    reply = api.patch(f"/api/organizations/{make.organization()}", json={"website": website})
    assert reply.status_code == 422


@pytest.mark.parametrize(
    "website", ["java\tscript:alert(1)", "java\nscript:alert(1)", "//evil.example", "\x01javascript:alert(1)"]
)
def test_a_website_with_hidden_characters_can_only_end_up_as_a_web_address(api, website):
    reply = api.post("/api/organizations", json={"name": "Acme", "website": website})
    assert reply.status_code == 422 or reply.json()["website"].startswith(("http://", "https://"))


# Trusted hosts and the built app


def test_render_s_address_is_trusted_only_when_render_gives_one(monkeypatch):
    from accountable import main

    monkeypatch.delenv("RENDER_EXTERNAL_HOSTNAME", raising=False)
    assert main.trusted_hosts() == ["localhost", "127.0.0.1"]
    monkeypatch.setenv("RENDER_EXTERNAL_HOSTNAME", "accountable.onrender.com")
    assert main.trusted_hosts() == ["localhost", "127.0.0.1", "accountable.onrender.com"]


THEME_SCRIPT = "document.documentElement.dataset.theme = 'dark';"
PAGE = f'<!doctype html><html><head><script>{THEME_SCRIPT}</script></head><body><script type="module" src="/assets/app.js"></script></body></html>'


@pytest.fixture
def built(tmp_path, monkeypatch, database):
    from accountable import main

    folder = tmp_path / "dist"
    (folder / "assets").mkdir(parents=True)
    (folder / "index.html").write_text(PAGE)
    (folder / "assets" / "app.js").write_text("console.log('app')")
    (tmp_path / "secret.txt").write_text("outside the build")
    monkeypatch.setattr(main, "FRONTEND", folder)
    monkeypatch.setenv("SUPABASE_URL", "https://abcd.supabase.co")
    return TestClient(app, base_url=LOCAL)


@pytest.mark.parametrize("path", ["/", "/index.html", "/deals/12", "/organizations", "/no-such-page"])
def test_every_address_gets_the_built_page_with_its_policy(built, path):
    reply = built.get(path)
    assert reply.status_code == 200
    assert reply.text == PAGE
    policy = dict(part.split(" ", 1) for part in reply.headers["content-security-policy"].split("; "))
    digest = base64.b64encode(hashlib.sha256(THEME_SCRIPT.encode()).digest()).decode()
    assert policy["script-src"] == f"'self' 'sha256-{digest}'"
    assert policy["connect-src"] == "'self' https://abcd.supabase.co"
    assert policy["default-src"] == "'self'"
    assert policy["font-src"] == "'self'"
    assert policy["frame-ancestors"] == "'none'"
    assert reply.headers["x-frame-options"] == "DENY"
    assert reply.headers["x-content-type-options"] == "nosniff"
    assert reply.headers["referrer-policy"] == "no-referrer"
    assert reply.headers["cache-control"] == "no-cache"


def test_built_files_are_served_by_name(built):
    reply = built.get("/assets/app.js")
    assert reply.status_code == 200
    assert reply.text == "console.log('app')"


@pytest.mark.parametrize("path", ["/../secret.txt", "/assets/../../secret.txt", "/%2e%2e/secret.txt"])
def test_nothing_outside_the_build_is_served(built, path):
    reply = built.get(path)
    assert "outside the build" not in reply.text


@pytest.mark.parametrize("path", ["/api", "/api/nothing-here", "/api/deals/1/nothing"])
def test_an_unknown_api_address_is_a_json_404_not_the_app(built, path):
    reply = built.get(path)
    assert reply.status_code == 404
    assert reply.headers["content-type"].startswith("application/json")
