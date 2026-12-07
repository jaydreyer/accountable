"""Settings read from the environment each time they're needed, so tests can change them."""

import os
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = REPO_ROOT / "data" / "accountable.db"
FRONTEND_DIST = REPO_ROOT / "frontend" / "dist"


def db_path() -> Path:
    value = os.environ.get("ACCOUNTABLE_DB_PATH")
    return Path(value).resolve() if value else DEFAULT_DB_PATH


def is_default_db_path(path: Path) -> bool:
    return Path(path).resolve() == DEFAULT_DB_PATH.resolve()


def port() -> int:
    return int(os.environ.get("ACCOUNTABLE_PORT", "8000"))


def test_mode() -> bool:
    return os.environ.get("ACCOUNTABLE_TEST_MODE") == "1"
