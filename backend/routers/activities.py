from datetime import date

from fastapi import APIRouter, Query, Request, Response

from ..pagination import DEFAULT_LIMIT, MAX_LIMIT
from ..schemas import Activity, ActivityCreate, ActivityPage, ActivityUpdate
from ..services import activities as service
from .common import errors, tx

router = APIRouter(tags=["activities"])


@router.get(
    "/activities",
    response_model=ActivityPage,
    summary="List activities",
    description="Newest first. `follow_up_before` keeps those with a follow-up date before the given date.",
    responses=errors("validation_failed"),
)
def list_activities(
    request: Request,
    contact_id: str | None = None,
    deal_id: str | None = None,
    has_open_follow_up: bool | None = Query(None, description="True for follow-ups not yet done."),
    follow_up_before: date | None = None,
    cursor: str | None = None,
    limit: int = Query(DEFAULT_LIMIT, ge=1, le=MAX_LIMIT),
):
    with tx(request) as conn:
        return service.list_(conn, contact_id, deal_id, has_open_follow_up, follow_up_before, cursor, limit)


@router.post(
    "/activities",
    response_model=Activity,
    status_code=201,
    summary="Log an activity",
    description=(
        "A note, call or email on a contact or a deal. **Side effect (A2):** when `deal_id` is set and "
        "`contact_id` isn't, `contact_id` is filled in with the deal's main contact. `occurred_at` defaults to now."
    ),
    responses=errors("validation_failed"),
)
def create_activity(request: Request, data: ActivityCreate):
    with tx(request) as conn:
        return service.create(conn, data)


@router.get(
    "/activities/{activity_id}", response_model=Activity, summary="Get an activity", responses=errors("not_found")
)
def get_activity(request: Request, activity_id: str):
    with tx(request) as conn:
        return service.get(conn, activity_id)


@router.patch(
    "/activities/{activity_id}",
    response_model=Activity,
    summary="Update an activity",
    description="Changes only the fields sent. Stage changes return `409 activity_read_only` (R5).",
    responses=errors("validation_failed", "not_found", "activity_read_only"),
)
def update_activity(request: Request, activity_id: str, data: ActivityUpdate):
    with tx(request) as conn:
        return service.update_(conn, activity_id, data)


@router.delete(
    "/activities/{activity_id}",
    status_code=204,
    summary="Delete an activity",
    description="Stage changes return `409 activity_read_only` (R5). Deleting a missing activity returns `204`.",
    responses=errors("activity_read_only"),
)
def delete_activity(request: Request, activity_id: str):
    with tx(request) as conn:
        service.delete_(conn, activity_id)
    return Response(status_code=204)
