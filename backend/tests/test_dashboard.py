"""Each dashboard figure against a small hand-built data set, with today pinned to Dec 6, 2026."""

from datetime import date

from backend.services.dashboard import furthest_stage_index

API = "/api/v1"
USD = lambda cents: {"amount": cents, "currency": "USD"}  # noqa: E731


def metrics(make, today="2026-12-06"):
    return make.get(f"/dashboard_metrics?today={today}")


def closed(make, org, contact, stage, dollars, close_date):
    deal = make.deal(org, contact, value=USD(dollars * 100))
    make.patch(f"/deals/{deal['id']}", {"stage": stage})
    return make.patch(f"/deals/{deal['id']}", {"close_date": close_date})


def test_open_pipeline_and_expected(make):
    """[DB1] [DB5] [S6] open pipeline value and count, by stage and in total; expected revenue sums value times probability"""
    org = make.org()
    contact = make.contact(org)
    make.deal(org, contact, value=USD(1_000_000), stage="new")  # 10% → 100,000
    make.deal(org, contact, value=USD(2_000_000), stage="proposal")  # 50% → 1,000,000
    make.deal(org, contact, value=USD(500_000), stage="negotiation", probability=60)  # → 300,000
    closed(make, org, contact, "won", 50_000, "2026-12-01")
    m = metrics(make)
    assert m["open_pipeline"] == {"value": USD(3_500_000), "count": 3}
    assert m["expected_revenue"] == USD(1_400_000)
    by_stage = {s["stage"]: s for s in m["pipeline_by_stage"]["stages"]}
    assert by_stage["proposal"] == {"stage": "proposal", "deal_count": 1, "value": USD(2_000_000), "expected_revenue": USD(1_000_000)}
    assert by_stage["qualified"]["deal_count"] == 0
    assert m["pipeline_by_stage"]["total"] == {"deal_count": 3, "value": USD(3_500_000), "expected_revenue": USD(1_400_000)}


def test_revenue_this_month_and_change(make):
    """[DB1] revenue won this month, the change from last month, deals won this month"""
    org = make.org()
    contact = make.contact(org)
    closed(make, org, contact, "won", 30_000, "2026-12-01")
    closed(make, org, contact, "won", 10_000, "2026-12-06")
    closed(make, org, contact, "won", 50_000, "2026-11-30")
    closed(make, org, contact, "won", 20_000, "2026-10-31")
    closed(make, org, contact, "lost", 99_000, "2026-12-02")
    m = metrics(make)
    assert m["revenue_won_this_month"] == USD(4_000_000)
    assert m["revenue_won_last_month"] == USD(5_000_000)
    assert m["revenue_change_pct"] == -20.0
    assert m["deals_won_this_month"] == 2


def test_win_rate_90_days(make):
    """[DB1] the 90-day win rate is won ÷ (won + lost) by close date, and null with no closed deals"""
    assert metrics(make)["win_rate_90_days"] is None
    assert metrics(make)["revenue_change_pct"] is None
    org = make.org()
    contact = make.contact(org)
    closed(make, org, contact, "won", 1, "2026-12-06")
    closed(make, org, contact, "won", 1, "2026-09-08")  # 89 days before today: inside
    closed(make, org, contact, "lost", 1, "2026-10-01")
    closed(make, org, contact, "lost", 1, "2026-09-07")  # 90 days before: outside
    assert metrics(make)["win_rate_90_days"] == 66.7


def test_months(make):
    """[DB2] [DB3] revenue won and won and lost counts per month for 12 months, with empty months and month edges"""
    org = make.org()
    contact = make.contact(org)
    closed(make, org, contact, "won", 1_000, "2026-01-01")  # first day of the oldest month
    closed(make, org, contact, "won", 2_000, "2026-01-31")
    closed(make, org, contact, "lost", 5, "2026-06-30")
    closed(make, org, contact, "won", 7_000, "2026-12-01")
    closed(make, org, contact, "won", 9_000, "2025-12-31")  # 13 months ago: left out
    months = metrics(make)["months"]
    assert [m["month"] for m in months] == [f"2026-{n:02d}" for n in range(1, 13)]
    jan = months[0]
    assert (jan["revenue_won"], jan["won_count"], jan["lost_count"]) == (USD(300_000), 2, 0)
    june = months[5]
    assert (june["revenue_won"], june["won_count"], june["lost_count"]) == (USD(0), 0, 1)
    assert months[3] == {"month": "2026-04", "revenue_won": USD(0), "won_count": 0, "lost_count": 0}
    assert months[11]["revenue_won"] == USD(700_000)
    assert sum(m["won_count"] for m in months) == 3


def test_months_cross_year(make):
    """[DB2] the 12 months run back across a new year"""
    months = metrics(make, "2027-02-15")["months"]
    assert months[0]["month"] == "2026-03" and months[-1]["month"] == "2027-02"


def test_funnel(make):
    """[DB4] the funnel counts deals at or past each stage and lost deals up to their furthest stage"""
    org = make.org()
    contact = make.contact(org)
    straight = make.deal(org, contact, value=USD(100_00))
    make.patch(f"/deals/{straight['id']}", {"stage": "won"})  # straight from New to Won
    lost_at_proposal = make.deal(org, contact, value=USD(200_00))
    for stage in ("qualified", "proposal", "lost"):
        make.patch(f"/deals/{lost_at_proposal['id']}", {"stage": stage})
    make.deal(org, contact, value=USD(400_00), stage="qualified")  # no history: counts at New and Qualified
    backwards = make.deal(org, contact, value=USD(800_00))
    for stage in ("negotiation", "qualified"):
        make.patch(f"/deals/{backwards['id']}", {"stage": stage})  # reached Negotiation, now Qualified
    reopened = make.deal(org, contact, value=USD(1_600_00))
    for stage in ("lost", "new"):
        make.patch(f"/deals/{reopened['id']}", {"stage": stage})  # lost from New, reopened at New
    lost_no_history = make.deal(org, contact, value=USD(3_200_00), stage="lost")  # counts nowhere

    funnel = {f["stage"]: f for f in metrics(make)["funnel"]}
    # The won deal counts at every stage; the lost deal with no history counts nowhere.
    assert [funnel[s]["deal_count"] for s in ("new", "qualified", "proposal", "negotiation", "won")] == [5, 4, 3, 2, 1]
    assert funnel["new"]["value"] == USD(310_000)  # straight, lost at proposal, no history, backwards, reopened
    assert funnel["qualified"]["value"] == USD(150_000)  # straight, lost at proposal, no history, backwards
    assert funnel["proposal"]["value"] == USD(110_000)  # straight, lost at proposal, backwards
    assert funnel["negotiation"]["value"] == USD(90_000)  # straight, backwards
    assert funnel["won"]["value"] == USD(10_000)
    assert funnel["new"]["carried_pct"] is None
    assert funnel["qualified"]["carried_pct"] == round(150_000 / 310_000 * 100, 1)
    assert funnel["won"]["carried_pct"] == round(10_000 / 90_000 * 100, 1)


def test_funnel_won_band(make):
    """[DB4] Won counts deals that are won now, and the stages before carry them"""
    org = make.org()
    contact = make.contact(org)
    deal = make.deal(org, contact, value=USD(50_000))
    for stage in ("qualified", "proposal", "negotiation", "won"):
        make.patch(f"/deals/{deal['id']}", {"stage": stage})
    funnel = metrics(make)["funnel"]
    assert [f["deal_count"] for f in funnel] == [1, 1, 1, 1, 1]
    assert funnel[-1]["carried_pct"] == 100.0


def test_furthest_stage_index():
    """[DB4] a lost deal with no history counts nowhere; a moved-back deal keeps its furthest stage"""
    assert furthest_stage_index("lost", []) == -1
    assert furthest_stage_index("qualified", [("new", "proposal"), ("proposal", "qualified")]) == 2
    assert furthest_stage_index("new", [("new", "won"), ("won", "new")]) == 0
    assert furthest_stage_index("won", []) == 4


def test_recent_activity(client, make):
    """[DB6] the 10 latest activities, including one whose contact was cleared"""
    org = make.org()
    leaving, staying = make.contact(org), make.contact(org)
    deal = make.deal(org, leaving)
    make.activity(deal_id=deal["id"], description="On the deal")
    for i in range(11):
        make.activity(contact_id=staying["id"], description=f"Note {i}", occurred_at=f"2026-11-{i + 1:02d}T10:00:00Z")
    make.patch(f"/deals/{deal['id']}", {"main_contact_id": staying["id"]})
    assert client.delete(f"/api/v1/contacts/{leaving['id']}").status_code == 204
    recent = metrics(make)["recent_activities"]
    assert len(recent) == 10
    assert recent[0]["description"] == "On the deal"
    assert recent[0]["contact_id"] is None and recent[0]["deal_name"] == deal["name"]
    assert recent[1]["description"] == "Note 10"


def test_today_required(client):
    """[DB8] [API] today is required; a missing or badly formed one gives 422"""
    for query in ("", "?today=12/06/2026", "?today=2026-13-01"):
        response = client.get(f"{API}/dashboard_metrics{query}")
        assert response.status_code == 422
        assert response.json()["error"]["details"][0]["field"] == "today"


def test_reflects_changes(make):
    """[DB8] figures are worked out on every call, so a deal marked won shows at once"""
    org = make.org()
    contact = make.contact(org)
    deal = make.deal(org, contact, value=USD(1_000_000))
    before = metrics(make)
    make.patch(f"/deals/{deal['id']}", {"stage": "won"})
    after = metrics(make)
    assert before["deals_won_this_month"] == 0 and after["deals_won_this_month"] == 1
    assert after["revenue_won_this_month"] == USD(1_000_000)
    assert after["open_pipeline"]["count"] == before["open_pipeline"]["count"] - 1
