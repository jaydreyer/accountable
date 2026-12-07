"""Contacts: CRUD, search and filters, and the delete rule (D2)."""

from sqlalchemy import Connection, and_, delete, func, insert, or_, select, update

from ..db import activities, contacts, deals, organizations
from ..errors import CONTACT_IN_USE, ApiError, invalid, not_found
from ..ids import new_id
from ..pagination import paginate
from . import organizations as org_service
from .common import now_naive, require_present, utc


def _query():
    return select(contacts, organizations.c.name.label("organization_name")).select_from(
        contacts.join(organizations, organizations.c.id == contacts.c.organization_id)
    )


def to_out(row) -> dict:
    m = row._mapping
    return {
        "id": m["id"],
        "first_name": m["first_name"],
        "last_name": m["last_name"],
        "full_name": f"{m['first_name']} {m['last_name']}",
        "email": m["email"],
        "phone": m["phone"],
        "job_title": m["job_title"],
        "organization_id": m["organization_id"],
        "organization_name": m["organization_name"],
        "status": m["status"],
        "created_at": utc(m["created_at"]),
        "updated_at": utc(m["updated_at"]),
    }


def list_(conn: Connection, q, status, organization_id, cursor, limit) -> dict:
    c = contacts.c
    stmt = _query()
    if q:
        stmt = stmt.where(
            or_(
                c.first_name.icontains(q, autoescape=True),
                c.last_name.icontains(q, autoescape=True),
                c.email.icontains(q, autoescape=True),
                c.job_title.icontains(q, autoescape=True),
                c.phone.icontains(q, autoescape=True),
                (c.first_name + " " + c.last_name).icontains(q, autoescape=True),
            )
        )
    if status:
        stmt = stmt.where(c.status == status)
    if organization_id:
        stmt = stmt.where(c.organization_id == organization_id)
    stmt = stmt.order_by(func.lower(c.last_name), func.lower(c.first_name), c.id)
    return paginate(conn, stmt, cursor, limit, to_out)


def get(conn: Connection, contact_id: str) -> dict:
    row = conn.execute(_query().where(contacts.c.id == contact_id)).first()
    if row is None:
        raise not_found("contact")
    return to_out(row)


def find(conn: Connection, contact_id: str):
    return conn.execute(select(contacts).where(contacts.c.id == contact_id)).first()


def _check_organization(conn: Connection, organization_id: str) -> None:
    if not org_service.exists(conn, organization_id):
        raise invalid("organization_id", "Choose an organization that exists")


def create(conn: Connection, data) -> dict:
    _check_organization(conn, data.organization_id)
    stamp = now_naive()
    contact_id = new_id("con")
    conn.execute(insert(contacts).values(id=contact_id, created_at=stamp, updated_at=stamp, **data.model_dump()))
    return get(conn, contact_id)


def update_(conn: Connection, contact_id: str, data) -> dict:
    get(conn, contact_id)
    fields = data.model_dump(exclude_unset=True)
    require_present(
        fields,
        {"first_name": "First name", "last_name": "Last name", "organization_id": "Organization", "status": "Status"},
    )
    if "organization_id" in fields:
        # Moving to another organization is allowed; deals naming this contact show a notice (S7).
        _check_organization(conn, fields["organization_id"])
    conn.execute(update(contacts).where(contacts.c.id == contact_id).values(updated_at=now_naive(), **fields))
    return get(conn, contact_id)


def delete_plan(conn: Connection, contact_id: str) -> dict:
    """What deleting this contact would do (D2). Shared by the preview and the delete."""
    a = activities.c
    blocking = conn.execute(
        select(deals.c.id, deals.c.name).where(deals.c.main_contact_id == contact_id).order_by(deals.c.name)
    ).all()
    deleted = conn.execute(select(a.id).where(and_(a.contact_id == contact_id, a.deal_id.is_(None)))).scalars().all()
    kept = conn.execute(select(a.id).where(and_(a.contact_id == contact_id, a.deal_id.is_not(None)))).scalars().all()
    return {
        "blocking_deals": [{"id": r.id, "name": r.name} for r in blocking],
        "deleted_activity_ids": list(deleted),
        "kept_activity_ids": list(kept),
    }


def delete_(conn: Connection, contact_id: str) -> None:
    row = find(conn, contact_id)
    if row is None:
        return
    plan = delete_plan(conn, contact_id)
    if plan["blocking_deals"]:
        names = ", ".join(d["name"] for d in plan["blocking_deals"])
        raise ApiError(
            409,
            CONTACT_IN_USE,
            f"{row.first_name} {row.last_name} is the main contact of {names}. Change the main contact on those deals first.",
            [{"field": "deal_id", "issue": d["id"]} for d in plan["blocking_deals"]],
        )
    conn.execute(delete(activities).where(activities.c.id.in_(plan["deleted_activity_ids"])))
    conn.execute(
        update(activities).where(activities.c.id.in_(plan["kept_activity_ids"])).values(contact_id=None)
    )
    conn.execute(delete(contacts).where(contacts.c.id == contact_id))
