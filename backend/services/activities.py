"""Activities: CRUD, the contact filled in from the deal (A2), read-only stage changes (R5)."""

from sqlalchemy import Connection, delete, insert, select, update

from ..db import activities, contacts, deals
from ..errors import ACTIVITY_READ_ONLY, ApiError, invalid, not_found
from ..ids import new_id
from ..pagination import paginate
from .common import now_naive, require_present, to_naive_utc, utc


def _query():
    return select(
        activities,
        (contacts.c.first_name + " " + contacts.c.last_name).label("contact_name"),
        deals.c.name.label("deal_name"),
    ).select_from(
        activities.outerjoin(contacts, contacts.c.id == activities.c.contact_id).outerjoin(
            deals, deals.c.id == activities.c.deal_id
        )
    )


def newest_first():
    a = activities.c
    return [a.occurred_at.desc(), a.created_at.desc(), a.id.desc()]


def to_out(row) -> dict:
    m = row._mapping
    return {
        "id": m["id"],
        "type": m["type"],
        "contact_id": m["contact_id"],
        "contact_name": m["contact_name"],
        "deal_id": m["deal_id"],
        "deal_name": m["deal_name"],
        "description": m["description"],
        "occurred_at": utc(m["occurred_at"]),
        "follow_up_date": m["follow_up_date"],
        "is_follow_up_done": bool(m["is_follow_up_done"]),
        "from_stage": m["from_stage"],
        "to_stage": m["to_stage"],
        "created_at": utc(m["created_at"]),
        "updated_at": utc(m["updated_at"]),
    }


def list_(conn: Connection, contact_id, deal_id, has_open_follow_up, follow_up_before, cursor, limit) -> dict:
    a = activities.c
    stmt = _query()
    if contact_id:
        stmt = stmt.where(a.contact_id == contact_id)
    if deal_id:
        stmt = stmt.where(a.deal_id == deal_id)
    if has_open_follow_up is True:
        stmt = stmt.where(a.follow_up_date.is_not(None), a.is_follow_up_done.is_(False))
    elif has_open_follow_up is False:
        stmt = stmt.where((a.follow_up_date.is_(None)) | (a.is_follow_up_done.is_(True)))
    if follow_up_before:
        stmt = stmt.where(a.follow_up_date < follow_up_before)
    return paginate(conn, stmt.order_by(*newest_first()), cursor, limit, to_out)


def get(conn: Connection, activity_id: str) -> dict:
    row = conn.execute(_query().where(activities.c.id == activity_id)).first()
    if row is None:
        raise not_found("activity")
    return to_out(row)


def _find(conn: Connection, activity_id: str):
    return conn.execute(select(activities).where(activities.c.id == activity_id)).first()


def _refuse_stage_change(row) -> None:
    if row.type == "stage_change":
        raise ApiError(
            409,
            ACTIVITY_READ_ONLY,
            "Stage changes are a record of what happened, so they can't be edited or deleted.",
        )


def create(conn: Connection, data) -> dict:
    contact_id = data.contact_id
    if data.deal_id:
        deal = conn.execute(select(deals.c.main_contact_id).where(deals.c.id == data.deal_id)).first()
        if deal is None:
            raise invalid("deal_id", "Choose a deal that exists")
        if not contact_id:
            contact_id = deal.main_contact_id  # A2
    if contact_id:
        if conn.execute(select(contacts.c.id).where(contacts.c.id == contact_id)).first() is None:
            raise invalid("contact_id", "Choose a contact that exists")
    if not contact_id and not data.deal_id:
        raise invalid("contact_id", "An activity needs a contact or a deal")
    stamp = now_naive()
    activity_id = new_id("act")
    conn.execute(
        insert(activities).values(
            id=activity_id,
            type=data.type,
            contact_id=contact_id,
            deal_id=data.deal_id,
            description=data.description,
            occurred_at=to_naive_utc(data.occurred_at) if data.occurred_at else stamp,
            follow_up_date=data.follow_up_date,
            is_follow_up_done=data.is_follow_up_done,
            created_at=stamp,
            updated_at=stamp,
        )
    )
    return get(conn, activity_id)


def update_(conn: Connection, activity_id: str, data) -> dict:
    row = _find(conn, activity_id)
    if row is None:
        raise not_found("activity")
    _refuse_stage_change(row)
    fields = data.model_dump(exclude_unset=True)
    require_present(
        fields,
        {"type": "Type", "description": "Description", "occurred_at": "When it happened", "is_follow_up_done": "Done"},
    )
    if "occurred_at" in fields:
        fields["occurred_at"] = to_naive_utc(fields["occurred_at"])
    conn.execute(update(activities).where(activities.c.id == activity_id).values(updated_at=now_naive(), **fields))
    return get(conn, activity_id)


def delete_(conn: Connection, activity_id: str) -> None:
    row = _find(conn, activity_id)
    if row is None:
        return
    _refuse_stage_change(row)
    conn.execute(delete(activities).where(activities.c.id == activity_id))
