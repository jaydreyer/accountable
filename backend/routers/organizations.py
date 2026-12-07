from fastapi import APIRouter, Query, Request, Response

from ..pagination import DEFAULT_LIMIT, MAX_LIMIT
from ..schemas import Organization, OrganizationCreate, OrganizationPage, OrganizationUpdate
from ..services import organizations as service
from .common import errors, tx

router = APIRouter(tags=["organizations"])


@router.get(
    "/organizations",
    response_model=OrganizationPage,
    summary="List organizations",
    description="Ordered by name. `q` matches the name, industry or website, ignoring case.",
    responses=errors("validation_failed"),
)
def list_organizations(
    request: Request,
    q: str | None = Query(None, description="Text to search for."),
    cursor: str | None = None,
    limit: int = Query(DEFAULT_LIMIT, ge=1, le=MAX_LIMIT),
):
    with tx(request) as conn:
        return service.list_(conn, q, cursor, limit)


@router.post(
    "/organizations",
    response_model=Organization,
    status_code=201,
    summary="Create an organization",
    responses=errors("validation_failed"),
)
def create_organization(request: Request, data: OrganizationCreate):
    with tx(request) as conn:
        return service.create(conn, data)


@router.get(
    "/organizations/{organization_id}",
    response_model=Organization,
    summary="Get an organization",
    description="With its counts of contacts, deals and open deals, and the value of its open deals.",
    responses=errors("not_found"),
)
def get_organization(request: Request, organization_id: str):
    with tx(request) as conn:
        return service.get(conn, organization_id)


@router.patch(
    "/organizations/{organization_id}",
    response_model=Organization,
    summary="Update an organization",
    description="Changes only the fields sent.",
    responses=errors("validation_failed", "not_found"),
)
def update_organization(request: Request, organization_id: str, data: OrganizationUpdate):
    with tx(request) as conn:
        return service.update_(conn, organization_id, data)


@router.delete(
    "/organizations/{organization_id}",
    status_code=204,
    summary="Delete an organization",
    description=(
        "**Side effects (D1):** also deletes the organization's contacts, its deals, its deals' activities and "
        "its contacts' activities that aren't on a deal, in one transaction. Its contacts' activities on other "
        "organizations' deals stay on those deals with `contact_id` cleared (as D2). Refused with `409 contact_in_use` if one of its contacts "
        "is the main contact of a deal at another organization. Deleting a missing organization returns `204`."
    ),
    responses=errors("contact_in_use"),
)
def delete_organization(request: Request, organization_id: str):
    with tx(request) as conn:
        service.delete_(conn, organization_id)
    return Response(status_code=204)
