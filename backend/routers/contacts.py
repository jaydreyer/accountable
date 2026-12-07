from fastapi import APIRouter, Query, Request, Response

from ..pagination import DEFAULT_LIMIT, MAX_LIMIT
from ..schemas import Contact, ContactCreate, ContactPage, ContactStatus, ContactUpdate
from ..services import contacts as service
from .common import errors, tx

router = APIRouter(tags=["contacts"])


@router.get(
    "/contacts",
    response_model=ContactPage,
    summary="List contacts",
    description="Ordered by last name, then first name. `q` matches names, email, phone and job title, ignoring case.",
    responses=errors("validation_failed"),
)
def list_contacts(
    request: Request,
    q: str | None = None,
    status: ContactStatus | None = None,
    organization_id: str | None = None,
    cursor: str | None = None,
    limit: int = Query(DEFAULT_LIMIT, ge=1, le=MAX_LIMIT),
):
    with tx(request) as conn:
        return service.list_(conn, q, status, organization_id, cursor, limit)


@router.post(
    "/contacts",
    response_model=Contact,
    status_code=201,
    summary="Create a contact",
    description="The organization is required. Status defaults to `lead`.",
    responses=errors("validation_failed"),
)
def create_contact(request: Request, data: ContactCreate):
    with tx(request) as conn:
        return service.create(conn, data)


@router.get("/contacts/{contact_id}", response_model=Contact, summary="Get a contact", responses=errors("not_found"))
def get_contact(request: Request, contact_id: str):
    with tx(request) as conn:
        return service.get(conn, contact_id)


@router.patch(
    "/contacts/{contact_id}",
    response_model=Contact,
    summary="Update a contact",
    description=(
        "Changes only the fields sent. Moving a contact to another organization is allowed; deals that name "
        "them as main contact then report `main_contact_in_organization: false` until changed (S7)."
    ),
    responses=errors("validation_failed", "not_found"),
)
def update_contact(request: Request, contact_id: str, data: ContactUpdate):
    with tx(request) as conn:
        return service.update_(conn, contact_id, data)


@router.delete(
    "/contacts/{contact_id}",
    status_code=204,
    summary="Delete a contact",
    description=(
        "**Side effects (D2):** refused with `409 contact_in_use` while the contact is the main contact of any "
        "deal; the error's details list those deals. Otherwise deletes the activities linked only to this "
        "contact, and clears `contact_id` on activities that are also on a deal, which stay on the deal. "
        "Deleting a missing contact returns `204`."
    ),
    responses=errors("contact_in_use"),
)
def delete_contact(request: Request, contact_id: str):
    with tx(request) as conn:
        service.delete_(conn, contact_id)
    return Response(status_code=204)
