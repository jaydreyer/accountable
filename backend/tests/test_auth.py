"""The token check (U7) and the test sign-in stand-in. Keys are made in the tests, never fetched."""

import json
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import FastAPI
from fastapi.testclient import TestClient

from accountable import auth
from conftest import ALEX, JORDAN, KEY_ID, PUBLISHED_KEYS, SIGNING_KEY, SUPABASE_URL, token

ME = "/api/me"
OTHER_KEY = ec.generate_private_key(ec.SECP256R1())
# Taken before the tests replace it with their own keys.
REAL_FETCH = auth._fetch_keys
REAL_MONOTONIC = time.monotonic


def bearer(value: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {value}"}


def test_a_good_token_gives_the_right_person():
    person = auth.person_from_token(f"Bearer {token(ALEX)}")
    assert person == auth.Person(id="alex-id", email="alex@accountable.test", display_name="Alex Rivera")


def test_a_person_with_no_display_name_has_none():
    assert auth.person_from_token(f"Bearer {token(JORDAN)}").display_name is None


def test_the_person_comes_from_the_token_and_nothing_else(signed_out):
    reply = signed_out.get(ME, headers={**bearer(token(JORDAN)), "X-User-Id": "alex-id"}, params={"user": "alex-id"})
    assert reply.json()["email"] == "jordan@accountable.test"


@pytest.mark.parametrize(
    "headers",
    [
        {},
        {"Authorization": ""},
        {"Authorization": "Bearer"},
        {"Authorization": "Bearer "},
        {"Authorization": f"Basic {token()}"},
        {"Authorization": token()},
        bearer("not-a-token"),
        bearer("a.b.c"),
    ],
)
def test_a_missing_or_malformed_token_is_refused(signed_out, headers):
    reply = signed_out.get(ME, headers=headers)
    assert reply.status_code == 401
    assert reply.json() == {"detail": "Sign in first."}


@pytest.mark.parametrize(
    "bad_token",
    [
        pytest.param(lambda: token(key=OTHER_KEY), id="wrong signature"),
        pytest.param(lambda: token(exp=int(time.time()) - 10), id="expired"),
        pytest.param(lambda: token(iss="https://someone-else.example/auth/v1"), id="wrong issuer"),
        pytest.param(lambda: token(aud="anon"), id="wrong audience"),
        pytest.param(lambda: token(role="anon"), id="wrong role"),
        pytest.param(lambda: token(role="service_role"), id="service role"),
        pytest.param(lambda: token(email=None), id="no email"),
    ],
)
def test_a_token_that_doesnt_check_out_is_refused(signed_out, bad_token):
    reply = signed_out.get(ME, headers=bearer(bad_token()))
    assert reply.status_code == 401
    assert reply.json() == {"detail": "Sign in first."}


def test_a_token_with_no_expiry_is_refused(signed_out):
    unexpiring = jwt.encode(
        {
            "iss": f"{SUPABASE_URL}/auth/v1",
            "sub": "x",
            "aud": "authenticated",
            "role": "authenticated",
            "email": "a@b.c",
        },
        SIGNING_KEY,
        algorithm="ES256",
        headers={"kid": "test-key"},
    )
    assert signed_out.get(ME, headers=bearer(unexpiring)).status_code == 401


def test_an_unknown_key_sends_for_the_keys_once_then_is_refused(signed_out, published_keys):
    assert signed_out.get(ME, headers=bearer(token())).status_code == 200
    assert len(published_keys) == 1

    reply = signed_out.get(ME, headers=bearer(token(key=OTHER_KEY, key_id="unknown")))
    assert reply.status_code == 401
    assert len(published_keys) == 1  # Fetched under a minute ago, so not again.


def test_keys_are_sent_for_again_after_a_minute(signed_out, published_keys, monkeypatch):
    clock = [1000.0]
    monkeypatch.setattr(auth.time, "monotonic", lambda: clock[0])
    signed_out.get(ME, headers=bearer(token(key=OTHER_KEY, key_id="unknown")))
    signed_out.get(ME, headers=bearer(token(key=OTHER_KEY, key_id="unknown")))
    assert len(published_keys) == 1

    clock[0] += auth.REFETCH_SECONDS
    signed_out.get(ME, headers=bearer(token(key=OTHER_KEY, key_id="unknown")))
    assert len(published_keys) == 2


def test_a_known_key_is_never_sent_for_again(signed_out, published_keys):
    for _ in range(3):
        assert signed_out.get(ME, headers=bearer(token())).status_code == 200
    assert len(published_keys) == 1


def test_keys_that_cant_be_fetched_give_503(signed_out, monkeypatch):
    def unreachable():
        raise auth.KeysUnavailable("no network")

    monkeypatch.setattr(auth, "_fetch_keys", unreachable)
    reply = signed_out.get(ME, headers=bearer(token()))
    assert reply.status_code == 503
    assert reply.json() == {"detail": "Can't check your sign-in right now."}


def test_a_failed_fetch_isnt_tried_again_for_a_minute(signed_out, monkeypatch):
    clock = [1000.0]
    monkeypatch.setattr(auth.time, "monotonic", lambda: clock[0])
    tries: list[int] = []

    def unreachable():
        tries.append(1)
        raise auth.KeysUnavailable("no network")

    monkeypatch.setattr(auth, "_fetch_keys", unreachable)
    for _ in range(5):
        reply = signed_out.get(ME, headers=bearer(token(key=OTHER_KEY, key_id="made-up")))
        assert reply.status_code == 503
    assert len(tries) == 1

    clock[0] += auth.REFETCH_SECONDS
    signed_out.get(ME, headers=bearer(token(key=OTHER_KEY, key_id="made-up")))
    assert len(tries) == 2


def test_a_fetch_that_works_after_one_that_failed_is_used(signed_out, monkeypatch):
    clock = [1000.0]
    monkeypatch.setattr(auth.time, "monotonic", lambda: clock[0])
    answers = [auth.KeysUnavailable("no network"), PUBLISHED_KEYS]

    def flaky():
        answer = answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer

    monkeypatch.setattr(auth, "_fetch_keys", flaky)
    assert signed_out.get(ME, headers=bearer(token())).status_code == 503
    clock[0] += auth.REFETCH_SECONDS
    assert signed_out.get(ME, headers=bearer(token())).status_code == 200


def test_a_known_key_still_works_while_fetches_fail(signed_out, monkeypatch):
    assert signed_out.get(ME, headers=bearer(token())).status_code == 200

    def unreachable():
        raise auth.KeysUnavailable("no network")

    monkeypatch.setattr(auth, "_fetch_keys", unreachable)
    monkeypatch.setattr(auth.time, "monotonic", lambda: REAL_MONOTONIC() + auth.REFETCH_SECONDS)
    assert signed_out.get(ME, headers=bearer(token(key=OTHER_KEY, key_id="made-up"))).status_code == 503
    assert signed_out.get(ME, headers=bearer(token())).status_code == 200


def test_a_known_key_doesnt_wait_for_a_slow_fetch(signed_out, published_keys, monkeypatch):
    assert signed_out.get(ME, headers=bearer(token())).status_code == 200
    started, release = threading.Event(), threading.Event()

    def slow():
        started.set()
        release.wait(5)
        return PUBLISHED_KEYS

    monkeypatch.setattr(auth, "_fetch_keys", slow)
    monkeypatch.setattr(auth.time, "monotonic", lambda: REAL_MONOTONIC() + auth.REFETCH_SECONDS)
    waiting = threading.Thread(target=auth.keys.find, args=("made-up",))
    waiting.start()
    try:
        assert started.wait(5)
        assert auth.keys.find(KEY_ID) is not None
    finally:
        release.set()
        waiting.join()


def test_a_key_set_with_no_usable_keys_gives_503(signed_out, monkeypatch):
    monkeypatch.setattr(auth, "_fetch_keys", lambda: {"keys": []})
    assert signed_out.get(ME, headers=bearer(token())).status_code == 503


class Published(BaseHTTPRequestHandler):
    def do_GET(self):
        body = json.dumps(PUBLISHED_KEYS).encode() if self.path == "/auth/v1/.well-known/jwks.json" else b""
        self.send_response(200 if body else 404)
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format, *args):
        pass


def test_the_keys_are_fetched_from_where_supabase_publishes_them(monkeypatch):
    server = HTTPServer(("127.0.0.1", 0), Published)
    threading.Thread(target=server.handle_request, daemon=True).start()
    monkeypatch.setenv("SUPABASE_URL", f"http://127.0.0.1:{server.server_port}/")
    try:
        assert REAL_FETCH() == PUBLISHED_KEYS
    finally:
        server.server_close()


def test_keys_on_this_computer_are_fetched_past_any_proxy(monkeypatch):
    server = HTTPServer(("127.0.0.1", 0), Published)
    threading.Thread(target=server.handle_request, daemon=True).start()
    monkeypatch.setenv("SUPABASE_URL", f"http://127.0.0.1:{server.server_port}/")
    for name in ("HTTP_PROXY", "http_proxy", "ALL_PROXY", "all_proxy"):
        monkeypatch.setenv(name, "http://127.0.0.1:9")
    monkeypatch.setenv("NO_PROXY", "")
    monkeypatch.setenv("no_proxy", "")
    try:
        assert REAL_FETCH() == PUBLISHED_KEYS
    finally:
        server.server_close()


def test_keys_elsewhere_go_through_the_proxy(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "http://auth.example")
    for name in ("HTTP_PROXY", "http_proxy"):
        monkeypatch.setenv(name, "http://127.0.0.1:9")
    monkeypatch.setenv("NO_PROXY", "")
    monkeypatch.setenv("no_proxy", "")
    # The dead proxy refuses at once, without looking auth.example up.
    with pytest.raises(auth.KeysUnavailable, match="refused"):
        REAL_FETCH()


@pytest.mark.parametrize("url", ["", "ftp://auth.example", "http://127.0.0.1:1"])
def test_keys_that_cant_be_reached_are_unavailable(monkeypatch, url):
    monkeypatch.setenv("SUPABASE_URL", url)
    with pytest.raises(auth.KeysUnavailable):
        REAL_FETCH()


# The stand-in


@pytest.fixture
def stand_in(monkeypatch) -> TestClient:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("RENDER", raising=False)
    app = FastAPI()
    app.include_router(auth.stand_in_router(), prefix="/test-auth/auth/v1")
    return TestClient(app, base_url="http://localhost")


PEOPLE = json.loads(auth.PEOPLE_FILE.read_text())
PASSWORD = PEOPLE["password"]
TOKEN = "/test-auth/auth/v1/token"


def sign_in(stand_in: TestClient, email: str = "alex@accountable.test", password: str = PASSWORD):
    return stand_in.post(f"{TOKEN}?grant_type=password", json={"email": email, "password": password})


def test_the_stand_in_signs_in_the_made_up_people(stand_in):
    for person in PEOPLE["people"]:
        reply = sign_in(stand_in, person["email"])
        assert reply.status_code == 200
        session = reply.json()
        assert session["token_type"] == "bearer"
        assert session["user"]["id"] == person["id"]
        assert session["refresh_token"]


def test_a_stand_in_token_passes_the_real_check(stand_in, monkeypatch):
    keys = stand_in.get("/test-auth/auth/v1/.well-known/jwks.json").json()
    monkeypatch.setattr(auth, "_fetch_keys", lambda: keys)
    auth.keys.clear()

    alex = auth.person_from_token(f"Bearer {sign_in(stand_in).json()['access_token']}")
    jordan = auth.person_from_token(f"Bearer {sign_in(stand_in, 'jordan@accountable.test').json()['access_token']}")

    assert (alex.email, alex.display_name) == ("alex@accountable.test", "Alex Rivera")
    assert (jordan.email, jordan.display_name) == ("jordan@accountable.test", None)


@pytest.mark.parametrize(
    "email, password",
    [("alex@accountable.test", "wrong"), ("nobody@accountable.test", PASSWORD), ("", "")],
)
def test_the_stand_in_refuses_a_wrong_email_or_password_as_supabase_does(stand_in, email, password):
    reply = sign_in(stand_in, email, password)
    assert reply.status_code == 400
    assert reply.json() == {"code": "invalid_credentials", "message": "Invalid login credentials"}
    assert reply.headers["x-supabase-api-version"] == "2024-01-01"


def test_the_stand_in_renews_a_session_with_any_of_its_refresh_tokens(stand_in):
    first = sign_in(stand_in).json()
    renewed = stand_in.post(f"{TOKEN}?grant_type=refresh_token", json={"refresh_token": first["refresh_token"]})
    assert renewed.status_code == 200
    assert renewed.json()["refresh_token"] != first["refresh_token"]

    # Pages sharing a session each renew it with the refresh token they were given.
    again = stand_in.post(f"{TOKEN}?grant_type=refresh_token", json={"refresh_token": first["refresh_token"]})
    assert again.status_code == 200


def test_the_stand_in_refuses_an_unknown_refresh_token(stand_in):
    sign_in(stand_in)
    reply = stand_in.post(f"{TOKEN}?grant_type=refresh_token", json={"refresh_token": "made-up"})
    assert reply.status_code == 400
    assert reply.json()["code"] == "refresh_token_not_found"


def test_the_stand_in_reads_the_user_and_ends_sessions(stand_in):
    session = sign_in(stand_in).json()
    headers = bearer(session["access_token"])
    assert stand_in.get("/test-auth/auth/v1/user", headers=headers).json()["email"] == "alex@accountable.test"

    assert stand_in.post("/test-auth/auth/v1/logout?scope=local", headers=headers).status_code == 204

    assert stand_in.get("/test-auth/auth/v1/user", headers=headers).status_code == 403
    renewed = stand_in.post(f"{TOKEN}?grant_type=refresh_token", json={"refresh_token": session["refresh_token"]})
    assert renewed.status_code == 400


def test_the_stand_in_refuses_other_grants(stand_in):
    assert stand_in.post(f"{TOKEN}?grant_type=pkce", json={}).status_code == 400


@pytest.mark.parametrize("setting", ["DATABASE_URL", "RENDER"])
def test_the_stand_in_refuses_to_start_beside_the_teams_data(monkeypatch, setting):
    monkeypatch.setenv(setting, "postgresql://someone@db.example/postgres" if setting == "DATABASE_URL" else "true")
    with pytest.raises(RuntimeError, match="can't be used"):
        auth.stand_in_router()
