from datetime import date, timedelta

from sqlalchemy import select

from backend.db import activities

from .conftest import TODAY

API = "/api/v1"


def stage_changes(make, deal_id):
    return [a for a in make.get(f"/activities?deal_id={deal_id}")["data"] if a["type"] == "stage_change"]


def test_new_deal_takes_stage_probability(make):
    """[S2] a new deal takes its stage's probability"""
    assert make.deal()["probability"] == 10
    assert make.deal(stage="proposal")["probability"] == 50
    assert make.deal(stage="negotiation", probability=60)["probability"] == 60


def test_hand_set_probability_kept_then_replaced(make):
    """[S2] a hand-set probability is kept on other edits and replaced on a stage change"""
    deal = make.deal(stage="qualified")
    deal = make.patch(f"/deals/{deal['id']}", {"probability": 40})
    assert deal["probability"] == 40
    deal = make.patch(f"/deals/{deal['id']}", {"name": "Renamed", "value": {"amount": 5, "currency": "USD"}})
    assert deal["probability"] == 40
    deal = make.patch(f"/deals/{deal['id']}", {"stage": "proposal", "probability": 40})
    assert deal["probability"] == 50
    deal = make.patch(f"/deals/{deal['id']}", {"stage": "negotiation", "probability": 65})
    assert deal["probability"] == 65


def test_stage_change_writes_activity(make):
    """[S3] a stage change writes "Moved from Proposal to Negotiation", linked to the deal and its main contact"""
    deal = make.deal(stage="proposal")
    make.patch(f"/deals/{deal['id']}", {"stage": "negotiation"})
    [entry] = stage_changes(make, deal["id"])
    assert entry["description"] == "Moved from Proposal to Negotiation"
    assert entry["deal_id"] == deal["id"]
    assert entry["contact_id"] == deal["main_contact_id"]
    assert (entry["from_stage"], entry["to_stage"]) == ("proposal", "negotiation")
    make.patch(f"/deals/{deal['id']}", {"name": "No stage change"})
    assert len(stage_changes(make, deal["id"])) == 1


def test_won_and_lost_close_date_today(make):
    """[S4] moving to Won or Lost sets the close date to today; it can be edited after"""
    for stage in ("won", "lost"):
        deal = make.deal(close_date="2027-03-01")
        deal = make.patch(f"/deals/{deal['id']}", {"stage": stage})
        assert deal["close_date"] == TODAY.isoformat()
        assert deal["probability"] == (100 if stage == "won" else 0)
        deal = make.patch(f"/deals/{deal['id']}", {"close_date": "2026-11-30"})
        assert deal["close_date"] == "2026-11-30"


def test_reopen_and_won_to_lost(make):
    """[S4] moving from Won or Lost to an open stage sets the close date 30 days ahead; Won to Lost sets today"""
    deal = make.deal(stage="won", close_date="2026-10-01")
    deal = make.patch(f"/deals/{deal['id']}", {"stage": "qualified"})
    assert deal["close_date"] == (TODAY + timedelta(days=30)).isoformat()
    assert deal["probability"] == 25
    deal = make.deal(stage="won", close_date="2026-10-01")
    deal = make.patch(f"/deals/{deal['id']}", {"stage": "lost"})
    assert deal["close_date"] == TODAY.isoformat()
    deal = make.deal(stage="negotiation", close_date="2027-02-01")
    deal = make.patch(f"/deals/{deal['id']}", {"stage": "proposal"})
    assert deal["close_date"] == "2027-02-01"


def test_main_contact_from_another_organization(client, make):
    """[S7] a main contact from another organization is rejected with 422 validation_failed"""
    one, two = make.org(), make.org()
    outsider = make.contact(two)
    body = {
        "name": "Mismatch",
        "organization_id": one["id"],
        "main_contact_id": outsider["id"],
        "value": {"amount": 100, "currency": "USD"},
        "close_date": "2027-01-01",
    }
    response = client.post(f"{API}/deals", json=body)
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_failed"
    assert error["details"][0]["field"] == "main_contact_id"
    deal = make.deal(one)
    response = client.patch(f"{API}/deals/{deal['id']}", json={"main_contact_id": outsider["id"]})
    assert response.status_code == 422
    response = client.patch(f"{API}/deals/{deal['id']}", json={"organization_id": two["id"]})
    assert response.status_code == 422
    moved = make.patch(f"/deals/{deal['id']}", {"organization_id": two["id"], "main_contact_id": outsider["id"]})
    assert moved["organization_id"] == two["id"]


def test_main_contact_change_keeps_history(make):
    """[S8] changing the main contact leaves past activities on the old contact; the next stage change links to the new one"""
    org = make.org()
    old, new = make.contact(org), make.contact(org)
    deal = make.deal(org, old)
    make.activity(deal_id=deal["id"], description="Before the change")
    make.patch(f"/deals/{deal['id']}", {"stage": "qualified"})
    make.patch(f"/deals/{deal['id']}", {"main_contact_id": new["id"]})
    make.patch(f"/deals/{deal['id']}", {"stage": "proposal"})
    timeline = make.get(f"/activities?deal_id={deal['id']}")["data"]
    by_description = {a["description"]: a["contact_id"] for a in timeline}
    assert by_description["Before the change"] == old["id"]
    assert by_description["Moved from New to Qualified"] == old["id"]
    assert by_description["Moved from Qualified to Proposal"] == new["id"]
    assert len(make.get(f"/activities?contact_id={old['id']}")["data"]) == 2


def test_value_probability_currency_rules(client, make):
    """[T6] value below 0, probability outside 0–100 and a currency other than USD are rejected"""
    deal = make.deal()
    for body, field in (
        ({"value": {"amount": -1, "currency": "USD"}}, "value.amount"),
        ({"value": {"amount": 100, "currency": "EUR"}}, "value.currency"),
        ({"probability": 101}, "probability"),
        ({"probability": -5}, "probability"),
    ):
        response = client.patch(f"{API}/deals/{deal['id']}", json=body)
        assert response.status_code == 422, body
        assert response.json()["error"]["details"][0]["field"] == field


def test_filters(make):
    """[T9] [API] deals filter by stage, organization, main contact and open or closed"""
    org = make.org()
    contact = make.contact(org)
    open_deal = make.deal(org, contact, name="Open one")
    won = make.deal(stage="won", name="Won one")
    assert [d["name"] for d in make.get("/deals?stage=won")["data"]] == ["Won one"]
    assert [d["id"] for d in make.get(f"/deals?organization_id={org['id']}")["data"]] == [open_deal["id"]]
    assert [d["id"] for d in make.get(f"/deals?main_contact_id={contact['id']}")["data"]] == [open_deal["id"]]
    assert [d["id"] for d in make.get("/deals?is_open=false")["data"]] == [won["id"]]
    assert [d["id"] for d in make.get("/deals?q=open")["data"]] == [open_deal["id"]]


def test_expected_revenue(make):
    """[S6] a deal's expected revenue is its value times its probability"""
    deal = make.deal(value={"amount": 4_820_000, "currency": "USD"}, stage="proposal")
    assert deal["expected_revenue"] == {"amount": 2_410_000, "currency": "USD"}


def test_stage_change_entry_in_database(make, engine):
    """[S3] the stage-change entry is stored with from and to stages"""
    deal = make.deal()
    make.patch(f"/deals/{deal['id']}", {"stage": "won"})
    with engine.connect() as conn:
        row = conn.execute(select(activities).where(activities.c.deal_id == deal["id"])).one()
    assert (row.type, row.from_stage, row.to_stage) == ("stage_change", "new", "won")
