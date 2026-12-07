"""POST /test_resets: test mode only, and never on the default database."""

from fastapi import APIRouter, Request, Response

from .. import clock
from ..config import is_default_db_path
from ..errors import ApiError
from ..services.sample_data import load_sample_data
from .common import tx

router = APIRouter(include_in_schema=False)


@router.post("/test_resets", status_code=204)
def create_test_reset(request: Request):
    if is_default_db_path(request.app.state.db_path):
        raise ApiError(403, "forbidden", "Test resets never run on the default database.")
    with tx(request) as conn:
        load_sample_data(conn, clock.today())
    return Response(status_code=204)
