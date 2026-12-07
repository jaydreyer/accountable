"""Counts of what a delete would remove, from the same queries the deletes use."""

from sqlalchemy import Connection, select

from ..db import contacts, deals, organizations
from ..errors import not_found
from . import contacts as contact_service
from . import deals as deal_service
from . import organizations as org_service


def preview(conn: Connection, record_type: str, record_id: str) -> dict:
    base = {"record_type": record_type, "record_id": record_id, "blocking_deals": []}
    if record_type == "organization":
        name = conn.execute(select(organizations.c.name).where(organizations.c.id == record_id)).scalar()
        if name is None:
            raise not_found("organization")
        plan = org_service.cascade(conn, record_id)
        return {
            **base,
            "name": name,
            "can_delete": not plan["blocking_deals"],
            "blocking_deals": plan["blocking_deals"],
            "counts": {
                "contacts": len(plan["contact_ids"]),
                "deals": len(plan["deal_ids"]),
                "activities": len(plan["activity_ids"]),
                "activities_kept_on_deals": len(plan["kept_activity_ids"]),
            },
        }
    if record_type == "contact":
        row = conn.execute(
            select(contacts.c.first_name, contacts.c.last_name).where(contacts.c.id == record_id)
        ).first()
        if row is None:
            raise not_found("contact")
        plan = contact_service.delete_plan(conn, record_id)
        return {
            **base,
            "name": f"{row.first_name} {row.last_name}",
            "can_delete": not plan["blocking_deals"],
            "blocking_deals": plan["blocking_deals"],
            "counts": {
                "contacts": 0,
                "deals": 0,
                "activities": len(plan["deleted_activity_ids"]),
                "activities_kept_on_deals": len(plan["kept_activity_ids"]),
            },
        }
    name = conn.execute(select(deals.c.name).where(deals.c.id == record_id)).scalar()
    if name is None:
        raise not_found("deal")
    plan = deal_service.cascade(conn, record_id)
    return {
        **base,
        "name": name,
        "can_delete": True,
        "counts": {"contacts": 0, "deals": 0, "activities": len(plan["activity_ids"]), "activities_kept_on_deals": 0},
    }
