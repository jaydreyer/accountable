"""Deals: CRUD and the stage rules S2–S4, S7 and S8, card positions (P2, P6) and the delete (D3)."""

from datetime import timedelta

from sqlalchemy import Connection, case, delete, func, insert, or_, select, update

from .. import clock
from .. import stages as st
from ..db import activities, contacts, deals, organizations
from ..errors import invalid, not_found
from ..ids import new_id
from ..pagination import paginate
from . import organizations as org_service
from .common import money, now_naive, require_present, utc

REOPEN_DAYS = 30
MIN_GAP = 1e-6


def _query():
    mc = contacts.alias("mc")
    return select(
        deals,
        organizations.c.name.label("organization_name"),
        (mc.c.first_name + " " + mc.c.last_name).label("main_contact_name"),
        mc.c.organization_id.label("main_contact_organization_id"),
    ).select_from(
        deals.join(organizations, organizations.c.id == deals.c.organization_id).join(
            mc, mc.c.id == deals.c.main_contact_id
        )
    )


def default_order():
    """Stage order, then position for open stages, newest close date first for Won and Lost."""
    d = deals.c
    stage_index = case(st.ORDER, value=d.stage)
    closed = d.stage.in_(st.CLOSED_STAGES)
    return [
        stage_index,
        case((closed, None), else_=d.position),
        case((closed, d.close_date), else_=None).desc(),
        case((closed, d.stage_changed_at), else_=None).desc(),
        d.id,
    ]


def expected_cents(value_cents: int, probability: int) -> int:
    return round(value_cents * probability / 100)


def to_out(row) -> dict:
    m = row._mapping
    return {
        "id": m["id"],
        "name": m["name"],
        "organization_id": m["organization_id"],
        "organization_name": m["organization_name"],
        "main_contact_id": m["main_contact_id"],
        "main_contact_name": m["main_contact_name"],
        "main_contact_in_organization": m["main_contact_organization_id"] == m["organization_id"],
        "stage": m["stage"],
        "value": money(m["value_cents"]),
        "probability": m["probability"],
        "expected_revenue": money(expected_cents(m["value_cents"], m["probability"])),
        "close_date": m["close_date"],
        "position": m["position"],
        "stage_changed_at": utc(m["stage_changed_at"]),
        "created_at": utc(m["created_at"]),
        "updated_at": utc(m["updated_at"]),
    }


def list_(conn: Connection, q, stage, organization_id, main_contact_id, is_open, cursor, limit) -> dict:
    d = deals.c
    stmt = _query()
    if q:
        stmt = stmt.where(
            or_(d.name.icontains(q, autoescape=True), organizations.c.name.icontains(q, autoescape=True))
        )
    if stage:
        stmt = stmt.where(d.stage == stage)
    if organization_id:
        stmt = stmt.where(d.organization_id == organization_id)
    if main_contact_id:
        stmt = stmt.where(d.main_contact_id == main_contact_id)
    if is_open is not None:
        stmt = stmt.where(d.stage.in_(st.OPEN_STAGES) if is_open else d.stage.in_(st.CLOSED_STAGES))
    return paginate(conn, stmt.order_by(*default_order()), cursor, limit, to_out)


def get(conn: Connection, deal_id: str) -> dict:
    row = conn.execute(_query().where(deals.c.id == deal_id)).first()
    if row is None:
        raise not_found("deal")
    return to_out(row)


def find(conn: Connection, deal_id: str):
    return conn.execute(select(deals).where(deals.c.id == deal_id)).first()


def _check_links(conn: Connection, organization_id: str, main_contact_id: str) -> None:
    """S7: the organization exists, and the main contact belongs to it."""
    if not org_service.exists(conn, organization_id):
        raise invalid("organization_id", "Choose an organization that exists")
    contact_org = conn.execute(
        select(contacts.c.organization_id).where(contacts.c.id == main_contact_id)
    ).scalar_one_or_none()
    if contact_org is None:
        raise invalid("main_contact_id", "Choose a main contact that exists")
    if contact_org != organization_id:
        raise invalid("main_contact_id", "The main contact must belong to the deal's organization")


def top_position(conn: Connection, stage: str, exclude_id: str | None = None) -> float:
    stmt = select(func.min(deals.c.position)).where(deals.c.stage == stage)
    if exclude_id:
        stmt = stmt.where(deals.c.id != exclude_id)
    lowest = conn.execute(stmt).scalar()
    return 1.0 if lowest is None else lowest - 1.0


def renumber_if_needed(conn: Connection, stage: str) -> None:
    """If two cards in an open column get closer than MIN_GAP, renumber the column 1, 2, 3…"""
    rows = conn.execute(
        select(deals.c.id, deals.c.position).where(deals.c.stage == stage).order_by(deals.c.position, deals.c.id)
    ).all()
    positions = [r.position for r in rows]
    if all(b - a >= MIN_GAP for a, b in zip(positions, positions[1:])):
        return
    for index, row in enumerate(rows, start=1):
        conn.execute(update(deals).where(deals.c.id == row.id).values(position=float(index)))


def create(conn: Connection, data) -> dict:
    _check_links(conn, data.organization_id, data.main_contact_id)
    stamp = now_naive()
    deal_id = new_id("deal")
    probability = data.probability if data.probability is not None else st.default_probability(data.stage)
    conn.execute(
        insert(deals).values(
            id=deal_id,
            name=data.name,
            organization_id=data.organization_id,
            main_contact_id=data.main_contact_id,
            stage=data.stage,
            value_cents=data.value.amount,
            probability=probability,
            close_date=data.close_date,
            position=top_position(conn, data.stage),
            stage_changed_at=stamp,
            created_at=stamp,
            updated_at=stamp,
        )
    )
    return get(conn, deal_id)


def update_(conn: Connection, deal_id: str, data) -> dict:
    current = find(conn, deal_id)
    if current is None:
        raise not_found("deal")
    fields = data.model_dump(exclude_unset=True)
    require_present(
        fields,
        {
            "name": "Name",
            "organization_id": "Organization",
            "main_contact_id": "Main contact",
            "stage": "Stage",
            "value": "Value",
            "probability": "Probability",
            "close_date": "Close date",
        },
    )
    stamp = now_naive()
    changes: dict = {"updated_at": stamp}

    if "name" in fields:
        changes["name"] = fields["name"]
    if "value" in fields:
        changes["value_cents"] = fields["value"]["amount"]

    organization_id = fields.get("organization_id", current.organization_id)
    main_contact_id = fields.get("main_contact_id", current.main_contact_id)
    if organization_id != current.organization_id or main_contact_id != current.main_contact_id:
        _check_links(conn, organization_id, main_contact_id)
        changes["organization_id"] = organization_id
        # S8: past activities keep their contact; only new ones use the new main contact.
        changes["main_contact_id"] = main_contact_id

    old_stage = current.stage
    new_stage = fields.get("stage", old_stage)
    stage_changed = new_stage != old_stage

    # S2: a stage change takes the new stage's probability, unless a different one is sent with it.
    sent_probability = fields.get("probability")
    if stage_changed:
        if sent_probability is not None and sent_probability != current.probability:
            changes["probability"] = sent_probability
        else:
            changes["probability"] = st.default_probability(new_stage)
    elif sent_probability is not None:
        changes["probability"] = sent_probability

    # S4: close dates on moves into, out of and between Won and Lost.
    sent_close = fields.get("close_date")
    close_date_sent_changed = sent_close is not None and sent_close != current.close_date
    if stage_changed and not close_date_sent_changed:
        if not st.is_open(new_stage):
            changes["close_date"] = clock.today()
        elif not st.is_open(old_stage):
            changes["close_date"] = clock.today() + timedelta(days=REOPEN_DAYS)
    elif sent_close is not None:
        changes["close_date"] = sent_close

    # P2: position applies to open columns only.
    if st.is_open(new_stage):
        if fields.get("position") is not None:
            changes["position"] = float(fields["position"])
        elif stage_changed:
            changes["position"] = top_position(conn, new_stage, exclude_id=deal_id)

    if stage_changed:
        changes["stage"] = new_stage
        changes["stage_changed_at"] = stamp

    conn.execute(update(deals).where(deals.c.id == deal_id).values(**changes))

    if stage_changed:
        # S3: the entry links to the deal and its current main contact.
        conn.execute(
            insert(activities).values(
                id=new_id("act"),
                type="stage_change",
                contact_id=main_contact_id,
                deal_id=deal_id,
                description=f"Moved from {st.label(old_stage)} to {st.label(new_stage)}",
                occurred_at=stamp,
                is_follow_up_done=False,
                from_stage=old_stage,
                to_stage=new_stage,
                created_at=stamp,
                updated_at=stamp,
            )
        )
    if "position" in changes:
        renumber_if_needed(conn, new_stage)
    return get(conn, deal_id)


def cascade(conn: Connection, deal_id: str) -> dict:
    """What deleting this deal removes (D3). Shared by the preview and the delete."""
    ids = conn.execute(select(activities.c.id).where(activities.c.deal_id == deal_id)).scalars().all()
    return {"activity_ids": list(ids)}


def delete_(conn: Connection, deal_id: str) -> None:
    if find(conn, deal_id) is None:
        return
    plan = cascade(conn, deal_id)
    conn.execute(delete(activities).where(activities.c.id.in_(plan["activity_ids"])))
    conn.execute(delete(deals).where(deals.c.id == deal_id))
