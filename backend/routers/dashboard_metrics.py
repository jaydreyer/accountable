from datetime import date

from fastapi import APIRouter, Query, Request

from ..schemas import DashboardMetrics
from ..services import dashboard as service
from .common import errors, tx

router = APIRouter(tags=["dashboard_metrics"])


@router.get(
    "/dashboard_metrics",
    response_model=DashboardMetrics,
    summary="Get the dashboard figures",
    description=(
        "Everything the dashboard needs (DB1–DB6), worked out from the data on every call (DB8). `today` is the "
        "computer's local date; every figure uses calendar dates and `today`, so no time zone is needed."
    ),
    responses=errors("validation_failed"),
)
def get_dashboard_metrics(
    request: Request,
    today: date = Query(description="The computer's local date, `YYYY-MM-DD`.", examples=["2026-12-06"]),
):
    with tx(request) as conn:
        return service.metrics(conn, today)
