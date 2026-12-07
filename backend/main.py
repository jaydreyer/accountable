"""The FastAPI app: the /api/v1 API, its error model, and the built frontend (G7)."""

import logging
import secrets
import sys
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import clock, config
from .db import SchemaMismatchError, check_schema, make_engine
from .errors import INTERNAL_ERROR, NOT_FOUND, VALIDATION_FAILED, ApiError
from .routers import activities, contacts, dashboard_metrics, deals, deletion_previews, organizations, stages
from .services.sample_data import load_sample_data

log = logging.getLogger("accountable")

ALLOWED_HOSTS = ("localhost", "127.0.0.1")

API_DESCRIPTION = """\
`crm_records_v1`: the Accountable CRM's records API.

Status: pre-production. Breaking changes are allowed within v1 until the MVP ships.

Conventions: snake_case, no verbs in paths, an `X-Request-Id` header on every response, money as
`{ "amount": cents, "currency": "USD" }`, timestamps in ISO 8601 UTC and calendar dates as `YYYY-MM-DD`.
Collections return `{ "data": [...], "pagination": { "next_cursor", "has_more" } }` with `cursor` and
`limit` (default 20, maximum 100). Rate-limit headers are left out on purpose: the app runs locally for one user.
"""


def _request_id(request: Request) -> str:
    return getattr(request.state, "request_id", None) or f"req_{secrets.token_hex(6)}"


def _error_response(request: Request, status: int, code: str, message: str, details=None) -> JSONResponse:
    request_id = _request_id(request)
    return JSONResponse(
        status_code=status,
        content={"error": {"code": code, "message": message, "details": details or [], "request_id": request_id}},
        headers={"X-Request-Id": request_id},
    )


def _field_label(field: str) -> str:
    return field.split(".")[0].replace("_", " ").capitalize()


def _validation_details(exc: RequestValidationError) -> list[dict]:
    details = []
    for error in exc.errors():
        loc = [str(part) for part in error.get("loc", ()) if part not in ("body", "query", "path")]
        field = ".".join(loc) or "body"
        kind = error.get("type", "")
        message = str(error.get("msg", "Invalid value")).removeprefix("Value error, ")
        if kind == "missing" or (kind == "string_too_short" and error.get("ctx", {}).get("min_length") == 1):
            message = f"{_field_label(field)} is required"
        elif kind == "json_invalid":
            message = "The request body isn't valid JSON"
        details.append({"field": field, "issue": message})
    return details


def build_api(engine, db_path: Path, test_mode: bool) -> FastAPI:
    api = FastAPI(
        title="crm_records_v1",
        version="1.0.0",
        description=API_DESCRIPTION,
        openapi_url="/openapi.json",
        docs_url="/docs",
        redoc_url=None,
        servers=[{"url": "http://localhost:8000/api/v1", "description": "Accountable running on this computer"}],
        root_path_in_servers=False,
    )
    api.state.engine = engine
    api.state.db_path = db_path

    @api.middleware("http")
    async def request_id_middleware(request: Request, call_next):
        request.state.request_id = request.headers.get("X-Request-Id") or f"req_{secrets.token_hex(6)}"
        response = await call_next(request)
        response.headers["X-Request-Id"] = request.state.request_id
        return response

    @api.exception_handler(ApiError)
    async def api_error_handler(request: Request, exc: ApiError):
        return _error_response(request, exc.status, exc.code, exc.message, exc.details)

    @api.exception_handler(RequestValidationError)
    async def validation_handler(request: Request, exc: RequestValidationError):
        details = _validation_details(exc)
        return _error_response(request, 422, VALIDATION_FAILED, details[0]["issue"] if details else "Invalid request", details)

    @api.exception_handler(StarletteHTTPException)
    async def http_error_handler(request: Request, exc: StarletteHTTPException):
        if exc.status_code == 404:
            return _error_response(request, 404, NOT_FOUND, "There's nothing at this address.")
        code = "method_not_allowed" if exc.status_code == 405 else "http_error"
        return _error_response(request, exc.status_code, code, str(exc.detail))

    @api.exception_handler(Exception)
    async def unexpected_handler(request: Request, exc: Exception):
        log.exception("Unexpected error", exc_info=exc)
        return _error_response(request, 500, INTERNAL_ERROR, "Something went wrong on our side. Try again.")

    for module in (stages, organizations, contacts, deals, activities, deletion_previews, dashboard_metrics):
        api.include_router(module.router)
    if test_mode:
        from .routers import test_resets

        api.include_router(test_resets.router)
    return api


def create_app(db_path: Path | None = None, test_mode: bool | None = None, seed_new: bool = True) -> FastAPI:
    """Open (or create and seed) the database, then build the app. Raises SchemaMismatchError (X5)."""
    path = Path(db_path) if db_path else config.db_path()
    test_mode = config.test_mode() if test_mode is None else test_mode
    engine = make_engine(path)
    if check_schema(engine) and seed_new:
        with engine.begin() as conn:
            load_sample_data(conn, clock.today())  # G3: a brand-new database gets the sample data

    app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)
    # Only answer requests addressed to this computer, so a web page can't use DNS rebinding
    # to reach the API under its own domain and read or change the data.
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=list(ALLOWED_HOSTS))
    app.state.engine = engine
    app.mount("/api/v1", build_api(engine, path, test_mode))

    dist = config.FRONTEND_DIST

    @app.get("/{full_path:path}", include_in_schema=False)
    def frontend(full_path: str):
        index = dist / "index.html"
        if not index.exists():
            return HTMLResponse(
                "<p>The Accountable frontend hasn't been built yet. Run <code>npm start</code>.</p>", status_code=503
            )
        if full_path.startswith("api/"):
            return JSONResponse(status_code=404, content={"error": {"code": NOT_FOUND, "message": "Not found", "details": [], "request_id": ""}})
        candidate = (dist / full_path).resolve()
        if full_path and candidate.is_file() and candidate.is_relative_to(dist.resolve()):
            headers = {"Cache-Control": "public, max-age=31536000, immutable"} if full_path.startswith("assets/") else {}
            return FileResponse(candidate, headers=headers)
        return FileResponse(index, headers={"Cache-Control": "no-cache"})  # client routes (G7)

    return app


def main() -> None:
    import uvicorn

    try:
        app = create_app()
    except SchemaMismatchError as exc:
        print(f"\n{exc}\n", file=sys.stderr)
        sys.exit(3)
    uvicorn.run(app, host="127.0.0.1", port=config.port(), log_level="warning")


if __name__ == "__main__":
    main()
