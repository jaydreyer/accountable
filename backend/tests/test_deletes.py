from sqlalchemy import func, select

from backend.db import activities, contacts, deals, organizations

API = "/api/v1"


def count(engine, table, *where):
    with engine.connect() as conn:
        return conn.execute(select(func.count()).select_from(table).where(*where)).scalar()


def preview(make, record_type, record_id):
    return make.get(f"/deletion_previews/{record_type}/{record_id}")


def test_organization_cascade(client, make, engine):
    """[D1] [T5] an organization delete removes its contacts, deals and all their activities, and the preview counts match"""
    org = make.org(name="Acme")
    c1, c2 = make.contact(org), make.contact(org)
    d1 = make.deal(org, c1)
    make.deal(org, c2)
    make.patch(f"/deals/{d1['id']}", {"stage": "qualified"})  # one stage change
    make.activity(contact_id=c2["id"])
    make.activity(deal_id=d1["id"])
    other = make.deal()  # survives
    make.activity(deal_id=other["id"])

    p = preview(make, "organization", org["id"])
    assert p["can_delete"] is True
    assert p["counts"] == {"contacts": 2, "deals": 2, "activities": 3, "activities_kept_on_deals": 0}

    assert client.delete(f"{API}/organizations/{org['id']}").status_code == 204
    assert count(engine, organizations, organizations.c.id == org["id"]) == 0
    assert count(engine, contacts, contacts.c.organization_id == org["id"]) == 0
    assert count(engine, deals, deals.c.organization_id == org["id"]) == 0
    assert count(engine, activities) == 1
    assert make.get(f"/deals/{other['id']}")["id"] == other["id"]


def test_contact_in_use(client, make):
    """[D2] a contact delete is refused with 409 contact_in_use listing the deals while it's a main contact"""
    org = make.org()
    contact = make.contact(org)
    deal = make.deal(org, contact, name="Carrier portal")
    p = preview(make, "contact", contact["id"])
    assert p["can_delete"] is False
    assert p["blocking_deals"] == [{"id": deal["id"], "name": "Carrier portal"}]
    response = client.delete(f"{API}/contacts/{contact['id']}")
    assert response.status_code == 409
    error = response.json()["error"]
    assert error["code"] == "contact_in_use"
    assert "Carrier portal" in error["message"]
    assert error["details"] == [{"field": "deal_id", "issue": deal["id"]}]
    assert make.get(f"/contacts/{contact['id']}")["id"] == contact["id"]


def test_contact_delete_keeps_deal_activities(client, make, engine):
    """[D2] once allowed, contact-only activities go and deal-linked ones, stage changes included, stay with contact_id cleared"""
    org = make.org()
    old, new = make.contact(org), make.contact(org)
    deal = make.deal(org, old)
    make.patch(f"/deals/{deal['id']}", {"stage": "qualified"})  # stage change linked to old
    make.activity(deal_id=deal["id"], description="On the deal")
    make.activity(contact_id=old["id"], description="Contact only")
    make.patch(f"/deals/{deal['id']}", {"main_contact_id": new["id"]})

    p = preview(make, "contact", old["id"])
    assert p["can_delete"] is True
    assert p["counts"]["activities"] == 1
    assert p["counts"]["activities_kept_on_deals"] == 2

    assert client.delete(f"{API}/contacts/{old['id']}").status_code == 204
    timeline = make.get(f"/activities?deal_id={deal['id']}")["data"]
    assert sorted(a["description"] for a in timeline) == ["Moved from New to Qualified", "On the deal"]
    assert all(a["contact_id"] is None and a["contact_name"] is None for a in timeline)
    assert count(engine, activities) == 2


def test_deal_delete(client, make, engine):
    """[D3] a deal delete removes its activities, including stage changes"""
    deal = make.deal()
    make.patch(f"/deals/{deal['id']}", {"stage": "proposal"})
    make.activity(deal_id=deal["id"])
    assert preview(make, "deal", deal["id"])["counts"]["activities"] == 2
    assert client.delete(f"{API}/deals/{deal['id']}").status_code == 204
    assert count(engine, activities) == 0
    assert count(engine, deals) == 0


def test_delete_missing_is_204(client):
    """[T5] [API] deleting a missing record returns 204"""
    for path in ("organizations/org_x", "contacts/con_x", "deals/deal_x", "activities/act_x"):
        assert client.delete(f"{API}/{path}").status_code == 204


def test_preview_missing_and_bad_type(client):
    """[T5] [API] previews of missing records are 404; an unknown record type is 422"""
    assert client.get(f"{API}/deletion_previews/deal/deal_x").status_code == 404
    assert client.get(f"{API}/deletion_previews/widget/x").status_code == 422


def test_organization_delete_keeps_history_on_other_deals(client, make, engine):
    """[D1] [D2] an organization delete keeps its contacts' activities on other organizations' deals, with the contact cleared"""
    home, away = make.org(), make.org()
    ann, bob = make.contact(away), make.contact(away)
    deal = make.deal(away, ann)
    make.patch(f"/deals/{deal['id']}", {"stage": "qualified"})  # stage change linked to Ann
    make.activity(deal_id=deal["id"], description="Call on the deal")  # linked to Ann
    make.activity(contact_id=ann["id"], description="Contact only")
    make.patch(f"/deals/{deal['id']}", {"main_contact_id": bob["id"]})
    make.patch(f"/contacts/{ann['id']}", {"organization_id": home["id"]})

    p = preview(make, "organization", home["id"])
    assert p["can_delete"] is True
    assert p["counts"] == {"contacts": 1, "deals": 0, "activities": 1, "activities_kept_on_deals": 2}

    assert client.delete(f"{API}/organizations/{home['id']}").status_code == 204
    timeline = make.get(f"/activities?deal_id={deal['id']}")["data"]
    assert sorted(a["description"] for a in timeline) == ["Call on the deal", "Moved from New to Qualified"]
    assert all(a["contact_id"] is None for a in timeline)
    assert count(engine, activities) == 2


def test_organization_blocked_by_outside_deal(client, make):
    """[D1] an organization delete is refused while one of its contacts leads a deal elsewhere"""
    home, away = make.org(), make.org()
    contact = make.contact(away)
    deal = make.deal(away, contact)
    make.patch(f"/contacts/{contact['id']}", {"organization_id": home["id"]})
    p = preview(make, "organization", home["id"])
    assert p["can_delete"] is False
    assert p["blocking_deals"][0]["id"] == deal["id"]
    assert client.delete(f"{API}/organizations/{home['id']}").status_code == 409
