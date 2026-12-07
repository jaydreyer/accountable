from fastapi import APIRouter, Query, Request, Response

from ..pagination import DEFAULT_LIMIT, MAX_LIMIT
from ..schemas import Deal, DealCreate, DealPage, DealUpdate, StageId
from ..services import deals as service
from .common import errors, tx

router = APIRouter(tags=["deals"])


@router.get(
    "/deals",
    response_model=DealPage,
    summary="List deals",
    description=(
        "Ordered by stage, then by position in the open stages; Won and Lost by close date, newest first. "
        "`q` matches the deal or organization name, ignoring case."
    ),
    responses=errors("validation_failed"),
)
def list_deals(
    request: Request,
    q: str | None = None,
    stage: StageId | None = None,
    organization_id: str | None = None,
    main_contact_id: str | None = None,
    is_open: bool | None = None,
    cursor: str | None = None,
    limit: int = Query(DEFAULT_LIMIT, ge=1, le=MAX_LIMIT),
):
    with tx(request) as conn:
        return service.list_(conn, q, stage, organization_id, main_contact_id, is_open, cursor, limit)


@router.post(
    "/deals",
    response_model=Deal,
    status_code=201,
    summary="Create a deal",
    description=(
        "**Side effects:** the probability defaults to the stage's usual probability when left out (S2), and "
        "the deal goes to the top of its stage's column (P6). The main contact must belong to the organization "
        "(S7), or the request fails with `422 validation_failed`."
    ),
    responses=errors("validation_failed"),
)
def create_deal(request: Request, data: DealCreate):
    with tx(request) as conn:
        return service.create(conn, data)


@router.get("/deals/{deal_id}", response_model=Deal, summary="Get a deal", responses=errors("not_found"))
def get_deal(request: Request, deal_id: str):
    with tx(request) as conn:
        return service.get(conn, deal_id)


@router.patch(
    "/deals/{deal_id}",
    response_model=Deal,
    summary="Update a deal",
    description=(
        "Changes only the fields sent. **Side effects of a change of `stage`:**\n\n"
        "- S2: the probability becomes the new stage's usual probability, unless a different probability is sent "
        "in the same request.\n"
        "- S4: moving to Won or Lost sets the close date to today; moving from Won or Lost to an open stage sets it "
        "30 days ahead. A different `close_date` sent in the same request wins.\n"
        "- S3: a `stage_change` activity \"Moved from {old} to {new}\" is added, linked to the deal and its main "
        "contact (after any main-contact change in the same request).\n"
        "- P2: in an open stage the deal goes to `position` if sent, else to the top of the column. `position` is "
        "ignored for Won and Lost. If two positions in a column get closer than 1e-6 the column is renumbered "
        "1, 2, 3… in the same transaction.\n\n"
        "**Main contact (S7, S8):** a new main contact must belong to the deal's organization. Past activities "
        "keep the contact they were logged against."
    ),
    responses=errors("validation_failed", "not_found"),
)
def update_deal(request: Request, deal_id: str, data: DealUpdate):
    with tx(request) as conn:
        return service.update_(conn, deal_id, data)


@router.delete(
    "/deals/{deal_id}",
    status_code=204,
    summary="Delete a deal",
    description=(
        "**Side effects (D3):** also deletes every activity on the deal, stage changes included. "
        "Deleting a missing deal returns `204`."
    ),
    responses=errors(),
)
def delete_deal(request: Request, deal_id: str):
    with tx(request) as conn:
        service.delete_(conn, deal_id)
    return Response(status_code=204)
