"""Organizations: CRUD, search, counts and open value, and the cascade delete (D1)."""

from sqlalchemy import Connection, and_, delete, func, insert, or_, select, update

from ..db import activities, contacts, deals, organizations
from ..errors import CONTACT_IN_USE, ApiError, not_found
from ..ids import new_id
from ..pagination import paginate
from ..stages import OPEN_STAGES
from .common import money, now_naive, require_present, utc


def _query():
    o = organizations.c
    contact_count = select(func.count()).where(contacts.c.organization_id == o.id).scalar_subquery()
    deal_count = select(func.count()).where(deals.c.organization_id == o.id).scalar_subquery()
    open_count = (
        select(func.count())
        .where(deals.c.organization_id == o.id, deals.c.stage.in_(OPEN_STAGES))
        .scalar_subquery()
    )
    open_value = (
        select(func.coalesce(func.sum(deals.c.value_cents), 0))
        .where(deals.c.organization_id == o.id, deals.c.stage.in_(OPEN_STAGES))
        .scalar_subquery()
    )
    return select(
        organizations,
        contact_count.label("contact_count"),
        deal_count.label("deal_count"),
        open_count.label("open_deal_count"),
        open_value.label("open_value_cents"),
    )


def to_out(row) -> dict:
    m = row._mapping
    return {
        "id": m["id"],
        "name": m["name"],
        "website": m["website"],
        "industry": m["industry"],
        "notes": m["notes"],
        "contact_count": m["contact_count"],
        "deal_count": m["deal_count"],
        "open_deal_count": m["open_deal_count"],
        "open_value": money(m["open_value_cents"]),
        "created_at": utc(m["created_at"]),
        "updated_at": utc(m["updated_at"]),
    }


def list_(conn: Connection, q: str | None, cursor: str | None, limit: int) -> dict:
    stmt = _query()
    if q:
        o = organizations.c
        stmt = stmt.where(
            or_(
                o.name.icontains(q, autoescape=True),
                o.industry.icontains(q, autoescape=True),
                o.website.icontains(q, autoescape=True),
            )
        )
    stmt = stmt.order_by(func.lower(organizations.c.name), organizations.c.id)
    return paginate(conn, stmt, cursor, limit, to_out)


def get(conn: Connection, organization_id: str) -> dict:
    row = conn.execute(_query().where(organizations.c.id == organization_id)).first()
    if row is None:
        raise not_found("organization")
    return to_out(row)


def exists(conn: Connection, organization_id: str) -> bool:
    return conn.execute(select(organizations.c.id).where(organizations.c.id == organization_id)).first() is not None


def create(conn: Connection, data) -> dict:
    stamp = now_naive()
    org_id = new_id("org")
    conn.execute(insert(organizations).values(id=org_id, created_at=stamp, updated_at=stamp, **data.model_dump()))
    return get(conn, org_id)


def update_(conn: Connection, organization_id: str, data) -> dict:
    get(conn, organization_id)
    fields = data.model_dump(exclude_unset=True)
    require_present(fields, {"name": "Name"})
    conn.execute(
        update(organizations)
        .where(organizations.c.id == organization_id)
        .values(updated_at=now_naive(), **fields)
    )
    return get(conn, organization_id)


def cascade(conn: Connection, organization_id: str) -> dict:
    """What deleting this organization removes. Shared by the preview and the delete."""
    contact_ids = conn.execute(select(contacts.c.id).where(contacts.c.organization_id == organization_id)).scalars().all()
    deal_ids = conn.execute(select(deals.c.id).where(deals.c.organization_id == organization_id)).scalars().all()
    a = activities.c
    # Its deals' activities go, and so do its contacts' activities that aren't on any deal.
    activity_ids = (
        conn.execute(
            select(a.id).where(
                or_(a.deal_id.in_(deal_ids), and_(a.contact_id.in_(contact_ids), a.deal_id.is_(None)))
            )
        )
        .scalars()
        .all()
    )
    # Its contacts' activities on deals at other organizations stay on those deals with the
    # contact link cleared, as in D2, so a deal's history goes only when the deal does.
    kept_ids = (
        conn.execute(
            select(a.id).where(
                a.contact_id.in_(contact_ids), a.deal_id.is_not(None), a.deal_id.not_in(deal_ids)
            )
        )
        .scalars()
        .all()
    )
    # A contact who moved here from another organization may still be the main contact of a
    # deal outside this organization. Deleting them would break that deal, so it blocks (as D2).
    blocking = conn.execute(
        select(deals.c.id, deals.c.name)
        .where(deals.c.main_contact_id.in_(contact_ids), deals.c.organization_id != organization_id)
        .order_by(deals.c.name)
    ).all()
    return {
        "contact_ids": list(contact_ids),
        "deal_ids": list(deal_ids),
        "activity_ids": list(activity_ids),
        "kept_activity_ids": list(kept_ids),
        "blocking_deals": [{"id": r.id, "name": r.name} for r in blocking],
    }


def delete_(conn: Connection, organization_id: str) -> None:
    if not exists(conn, organization_id):
        return
    plan = cascade(conn, organization_id)
    if plan["blocking_deals"]:
        names = ", ".join(d["name"] for d in plan["blocking_deals"])
        raise ApiError(
            409,
            CONTACT_IN_USE,
            f"A contact here is the main contact of deals at another organization: {names}. Change those deals first.",
            [{"field": "deal_id", "issue": d["id"]} for d in plan["blocking_deals"]],
        )
    conn.execute(delete(activities).where(activities.c.id.in_(plan["activity_ids"])))
    conn.execute(
        update(activities).where(activities.c.id.in_(plan["kept_activity_ids"])).values(contact_id=None)
    )
    conn.execute(delete(deals).where(deals.c.id.in_(plan["deal_ids"])))
    conn.execute(delete(contacts).where(contacts.c.id.in_(plan["contact_ids"])))
    conn.execute(delete(organizations).where(organizations.c.id == organization_id))
