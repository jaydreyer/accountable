"""Who's signed in: the token check, and the test sign-in stand-in.

The browser signs in with Supabase Auth and sends its access token with every
request. The token is checked against the public keys Supabase publishes, and the
person is taken from it and nothing else in the request.

The stand-in answers the parts of Supabase Auth that supabase-js uses, for the
tests, npm run dev:local and ui-check, so they never reach Supabase.
"""

import json
import os
import secrets
import threading
import time
import urllib.request
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated, Any
from urllib.parse import urlsplit

import jwt
import jwt.algorithms
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import APIRouter, Body, Header, HTTPException, Query, Response
from fastapi.responses import JSONResponse

SIGN_IN_FIRST = "Sign in first."
CANT_CHECK = "Can't check your sign-in right now."
AUDIENCE = "authenticated"
# A key the token names that isn't in hand sends for the keys again, but at most this often.
REFETCH_SECONDS = 60
FETCH_TIMEOUT_SECONDS = 5

PEOPLE_FILE = Path(__file__).resolve().parents[2] / "e2e" / "people.json"
TEST_SIGN_IN = "ACCOUNTABLE_TEST_SIGN_IN"


@dataclass(frozen=True)
class Person:
    id: str
    email: str
    display_name: str | None


class KeysUnavailable(Exception):
    pass


def supabase_url() -> str:
    return os.environ.get("SUPABASE_URL", "").strip().rstrip("/")


def issuer() -> str:
    return f"{supabase_url()}/auth/v1"


LOOPBACK = {"127.0.0.1", "localhost", "::1"}


def _opener(url: str) -> urllib.request.OpenerDirector:
    """Asks this computer directly, never through a proxy, as for the stand-in. Anywhere else
    goes through whatever proxy the environment sets."""
    if urlsplit(url).hostname in LOOPBACK:
        return urllib.request.build_opener(urllib.request.ProxyHandler({}))
    return urllib.request.build_opener()


def _fetch_keys() -> dict[str, Any]:
    url = f"{issuer()}/.well-known/jwks.json"
    if not url.startswith(("http://", "https://")):
        raise KeysUnavailable("SUPABASE_URL isn't set")
    try:
        with _opener(url).open(url, timeout=FETCH_TIMEOUT_SECONDS) as reply:
            return json.load(reply)
    except (OSError, ValueError) as error:
        raise KeysUnavailable(str(error)) from error


class Keys:
    """Supabase's public keys, kept in memory.

    A fetch that fails counts towards the once-a-minute limit too, so tokens naming made-up
    keys can't send for them on every request while Supabase is slow or out of reach. Only
    one fetch runs at a time, and a key already in hand is found without waiting for it.
    """

    def __init__(self) -> None:
        self._keys: dict[str, jwt.PyJWK] = {}
        self._tried_at: float | None = None
        self._failed = False
        self._lock = threading.Lock()
        self._fetching = threading.Lock()

    def clear(self) -> None:
        with self._fetching, self._lock:
            self._keys = {}
            self._tried_at = None
            self._failed = False

    def _known(self, key_id: str) -> jwt.PyJWK | None:
        with self._lock:
            return self._keys.get(key_id)

    def _tried_recently(self) -> bool:
        """Whether a fetch was tried under a minute ago. Raises if that fetch failed."""
        with self._lock:
            if self._tried_at is None or time.monotonic() - self._tried_at >= REFETCH_SECONDS:
                return False
            if self._failed:
                raise KeysUnavailable("the last fetch failed under a minute ago")
            return True

    def _refetch(self) -> None:
        with self._lock:
            self._tried_at = time.monotonic()
        try:
            published = jwt.PyJWKSet.from_dict(_fetch_keys())
        except (KeysUnavailable, jwt.PyJWKSetError) as error:
            with self._lock:
                self._failed = True
            raise KeysUnavailable(str(error)) from error
        with self._lock:
            self._keys = {key.key_id: key for key in published.keys if key.key_id}
            self._failed = False

    def find(self, key_id: str) -> jwt.PyJWK | None:
        if key := self._known(key_id):
            return key
        with self._fetching:
            # Another request may have fetched the keys while this one waited.
            if key := self._known(key_id):
                return key
            if self._tried_recently():
                return None
            self._refetch()
            return self._known(key_id)


keys = Keys()


def _refuse() -> HTTPException:
    return HTTPException(401, SIGN_IN_FIRST, headers={"WWW-Authenticate": "Bearer"})


def _claims(token: str) -> dict[str, Any]:
    try:
        key_id = jwt.get_unverified_header(token).get("kid")
    except jwt.InvalidTokenError as error:
        raise _refuse() from error
    if not isinstance(key_id, str):
        raise _refuse()
    try:
        key = keys.find(key_id)
    except KeysUnavailable as error:
        raise HTTPException(503, CANT_CHECK) from error
    if key is None:
        raise _refuse()
    try:
        claims = jwt.decode(
            token,
            key=key,
            algorithms=[key.algorithm_name],
            audience=AUDIENCE,
            issuer=issuer(),
            options={"require": ["exp", "iss", "aud", "sub"]},
        )
    except jwt.InvalidTokenError as error:
        raise _refuse() from error
    if claims.get("role") != AUDIENCE:
        raise _refuse()
    return claims


def person_from_token(authorization: Annotated[str | None, Header()] = None) -> Person:
    """The person the Bearer token names, or 401 "Sign in first."."""
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise _refuse()
    claims = _claims(token.strip())
    metadata = claims.get("user_metadata")
    display_name = metadata.get("display_name") if isinstance(metadata, dict) else None
    email = claims.get("email")
    if not isinstance(email, str) or not email:
        raise _refuse()
    return Person(
        id=str(claims["sub"]),
        email=email,
        display_name=(display_name.strip() or None) if isinstance(display_name, str) else None,
    )


# The test sign-in stand-in


def check_stand_in_allowed() -> None:
    """The stand-in must never sit in front of the team's data."""
    if os.environ.get("DATABASE_URL", "").strip():
        raise RuntimeError(f"{TEST_SIGN_IN} can't be used with DATABASE_URL set.")
    if os.environ.get("RENDER"):
        raise RuntimeError(f"{TEST_SIGN_IN} can't be used on Render.")


def test_sign_in_wanted() -> bool:
    return bool(os.environ.get(TEST_SIGN_IN))


SESSION_SECONDS = 3600
WRONG_PASSWORD = {"code": "invalid_credentials", "message": "Invalid login credentials"}
NO_REFRESH = {"code": "refresh_token_not_found", "message": "Invalid Refresh Token: Refresh Token Not Found"}
NO_SESSION = {"code": "session_not_found", "message": "Session from session_id claim in JWT does not exist"}
API_VERSION = {"X-Supabase-Api-Version": "2024-01-01"}


class StandIn:
    """Signs the made-up people in e2e/people.json in with tokens shaped like Supabase's."""

    def __init__(self) -> None:
        self.key = ec.generate_private_key(ec.SECP256R1())
        self.key_id = uuid.uuid4().hex
        listed = json.loads(PEOPLE_FILE.read_text())
        self.password: str = listed["password"]
        self.people: dict[str, dict[str, Any]] = {person["email"]: person for person in listed["people"]}
        # refresh token -> (session id, email), and the sessions still open.
        self.refresh_tokens: dict[str, tuple[str, str]] = {}
        self.sessions: set[str] = set()
        self.lock = threading.Lock()

    def public_keys(self) -> dict[str, Any]:
        public = json.loads(jwt.algorithms.ECAlgorithm.to_jwk(self.key.public_key()))
        return {"keys": [{**public, "kid": self.key_id, "alg": "ES256", "use": "sig", "key_ops": ["verify"]}]}

    def user(self, email: str) -> dict[str, Any]:
        person = self.people[email]
        metadata = {"display_name": person["display_name"]} if person["display_name"] else {}
        return {
            "id": person["id"],
            "aud": AUDIENCE,
            "role": AUDIENCE,
            "email": email,
            "email_confirmed_at": "2026-01-01T00:00:00Z",
            "app_metadata": {"provider": "email", "providers": ["email"]},
            "user_metadata": metadata,
            "identities": [],
            "created_at": "2026-01-01T00:00:00Z",
            "updated_at": "2026-01-01T00:00:00Z",
        }

    def session(self, email: str, session_id: str | None = None) -> dict[str, Any]:
        now = int(time.time())
        user = self.user(email)
        session_id = session_id or str(uuid.uuid4())
        claims = {
            "iss": issuer(),
            "sub": user["id"],
            "aud": AUDIENCE,
            "role": AUDIENCE,
            "email": email,
            "user_metadata": user["user_metadata"],
            "app_metadata": user["app_metadata"],
            "session_id": session_id,
            "iat": now,
            "exp": now + SESSION_SECONDS,
        }
        token = jwt.encode(claims, self.key, algorithm="ES256", headers={"kid": self.key_id})
        refresh_token = secrets.token_urlsafe(24)
        with self.lock:
            self.sessions.add(session_id)
            self.refresh_tokens[refresh_token] = (session_id, email)
        return {
            "access_token": token,
            "token_type": "bearer",
            "expires_in": SESSION_SECONDS,
            "expires_at": now + SESSION_SECONDS,
            "refresh_token": refresh_token,
            "user": user,
        }

    def sign_in(self, email: str, password: str) -> dict[str, Any] | None:
        if email not in self.people or not secrets.compare_digest(password, self.password):
            return None
        return self.session(email)

    def renew(self, refresh_token: str) -> dict[str, Any] | None:
        """A new token for the session. Unlike Supabase, a refresh token stays good until the
        session ends: the end-to-end tests share one session across pages, and a page whose
        clock is moved on renews it with the refresh token every other page holds too."""
        with self.lock:
            found = self.refresh_tokens.get(refresh_token)
        if found is None or found[0] not in self.sessions:
            return None
        session_id, email = found
        return self.session(email, session_id)

    def open_session(self, token: str) -> dict[str, Any] | None:
        """The claims of a token whose session hasn't been ended."""
        try:
            claims = jwt.decode(token, self.key.public_key(), algorithms=["ES256"], audience=AUDIENCE)
        except jwt.InvalidTokenError:
            return None
        return claims if claims.get("session_id") in self.sessions else None

    def end(self, session_id: str) -> None:
        with self.lock:
            self.sessions.discard(session_id)
            self.refresh_tokens = {
                token: found for token, found in self.refresh_tokens.items() if found[0] != session_id
            }


def stand_in_router() -> APIRouter:
    """Served under /test-auth/auth/v1 when ACCOUNTABLE_TEST_SIGN_IN is set."""
    check_stand_in_allowed()
    stand_in = StandIn()
    router = APIRouter()

    def refused(status: int, body: dict[str, str]) -> JSONResponse:
        return JSONResponse(body, status_code=status, headers=API_VERSION)

    def bearer(authorization: str | None) -> dict[str, Any] | None:
        scheme, _, token = (authorization or "").partition(" ")
        return stand_in.open_session(token) if scheme.lower() == "bearer" else None

    @router.get("/.well-known/jwks.json")
    def public_keys() -> dict[str, Any]:
        return stand_in.public_keys()

    @router.post("/token")
    def token(grant_type: Annotated[str, Query()], body: Annotated[dict[str, Any], Body()]) -> JSONResponse:
        if grant_type == "password":
            session = stand_in.sign_in(str(body.get("email", "")), str(body.get("password", "")))
            return JSONResponse(session, headers=API_VERSION) if session else refused(400, WRONG_PASSWORD)
        if grant_type == "refresh_token":
            session = stand_in.renew(str(body.get("refresh_token", "")))
            return JSONResponse(session, headers=API_VERSION) if session else refused(400, NO_REFRESH)
        return refused(400, {"code": "validation_failed", "message": "Unsupported grant type"})

    @router.get("/user")
    def user(authorization: Annotated[str | None, Header()] = None) -> JSONResponse:
        claims = bearer(authorization)
        if claims is None:
            return refused(403, NO_SESSION)
        return JSONResponse(stand_in.user(claims["email"]), headers=API_VERSION)

    @router.post("/logout")
    def logout(authorization: Annotated[str | None, Header()] = None) -> Response:
        claims = bearer(authorization)
        if claims is not None:
            stand_in.end(claims["session_id"])
        return Response(status_code=204, headers=API_VERSION)

    return router
