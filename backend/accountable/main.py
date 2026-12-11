import base64
import hashlib
import os
import re
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import FileResponse, JSONResponse

from accountable import auth, cli, db, users
from accountable.crm import schemas
from accountable.crm.routers import activities, contacts, dashboard, deals, meta, organizations, search

# Built by npm start and on Render. npm run dev leaves serving the frontend to Vite.
FRONTEND = db.ROOT / "frontend" / "dist"


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None]:
    db.prepare_database(cli.fill_sample)
    yield
    db.dispose()


app = FastAPI(title="Accountable", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)


def trusted_hosts() -> list[str]:
    """This computer, plus the onrender.com address Render gives the service."""
    hosts = ["localhost", "127.0.0.1"]
    render_host = os.environ.get("RENDER_EXTERNAL_HOSTNAME", "").strip()
    if render_host:
        hosts.append(render_host)
    return hosts


# Signing in is what keeps the records private. These stop other websites from
# reaching the app through someone's browser. No cross-origin middleware is added.
app.add_middleware(TrustedHostMiddleware, allowed_hosts=trusted_hosts())


@app.middleware("http")
async def json_only(request: Request, call_next):
    if request.method in ("POST", "PUT", "PATCH"):
        content_type = request.headers.get("content-type", "").split(";")[0].strip().lower()
        if content_type != "application/json":
            return JSONResponse({"detail": "Send JSON."}, status_code=415)
    return await call_next(request)


@app.exception_handler(RequestValidationError)
async def invalid_request(request: Request, error: RequestValidationError):
    fields = schemas.field_messages(error.errors())
    return JSONResponse({"detail": "Check the form.", "fields": fields}, status_code=422)


@app.exception_handler(schemas.FieldError)
async def invalid_field(request: Request, error: schemas.FieldError):
    return JSONResponse({"detail": "Check the form.", "fields": error.fields}, status_code=422)


@app.exception_handler(Exception)
async def unexpected_error(request: Request, error: Exception):
    # Always JSON, so the frontend can tell this from the proxy's empty reply
    # when the backend isn't there at all.
    return JSONResponse({"detail": "Something went wrong."}, status_code=500)


# Every route needs a valid token, and a route that needs the person also asks for it.
for router in (users, meta, organizations, contacts, deals, activities, dashboard, search):
    app.include_router(router.router, prefix="/api", dependencies=[Depends(users.signed_in)])

if auth.test_sign_in_wanted():
    app.include_router(auth.stand_in_router(), prefix="/test-auth/auth/v1")


# The built frontend

INLINE_SCRIPT = re.compile(r"<script>(.*?)</script>", re.DOTALL)


def _script_hashes(page: str) -> str:
    """The theme script in index.html, allowed by its hash rather than by allowing every inline script."""
    digests = (hashlib.sha256(script.encode()).digest() for script in INLINE_SCRIPT.findall(page))
    return " ".join(f"'sha256-{base64.b64encode(digest).decode()}'" for digest in digests)


def content_security_policy(page: str) -> str:
    sign_in = urlsplit(auth.supabase_url())
    sign_in_origin = f"{sign_in.scheme}://{sign_in.netloc}" if sign_in.scheme in ("http", "https") else ""
    return "; ".join(
        [
            "default-src 'self'",
            f"script-src 'self' {_script_hashes(page)}".strip(),
            # Toasts and charts set styles from JavaScript, which counts as inline.
            "style-src 'self' 'unsafe-inline'",
            "font-src 'self'",
            "img-src 'self' data:",
            f"connect-src 'self' {sign_in_origin}".strip(),
            "frame-ancestors 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "object-src 'none'",
        ]
    )


PAGE_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
}


def _built_file(path: str) -> Path | None:
    """A file in the built frontend, never one outside it."""
    if not path:
        return None
    wanted = (FRONTEND / path).resolve()
    if wanted.is_relative_to(FRONTEND.resolve()) and wanted.is_file():
        return wanted
    return None


@app.get("/{path:path}", include_in_schema=False)
def built_frontend(path: str):
    """The built app's files by name, and index.html for every other address, so each opens the app."""
    index = FRONTEND / "index.html"
    if path == "api" or path.startswith("api/") or not index.is_file():
        return JSONResponse({"detail": "Not Found"}, status_code=404)
    found = _built_file(path)
    # The page itself gets its policy however it's asked for, by name included.
    if found is not None and found != index.resolve():
        return FileResponse(found, headers={"X-Content-Type-Options": "nosniff"})
    page = index.read_text()
    headers = {**PAGE_HEADERS, "Content-Security-Policy": content_security_policy(page), "Cache-Control": "no-cache"}
    return FileResponse(index, headers=headers)
