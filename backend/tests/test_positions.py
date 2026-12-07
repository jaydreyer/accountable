from datetime import date

from sqlalchemy import select

from backend.db import deals

API = "/api/v1"


def column(make, stage):
    return [d["name"] for d in make.get(f"/deals?stage={stage}&limit=100")["data"]]


def test_new_deal_goes_to_top(make):
    """[P6] a new deal goes to the top of its column"""
    org = make.org()
    contact = make.contact(org)
    make.deal(org, contact, name="First", stage="qualified")
    make.deal(org, contact, name="Second", stage="qualified")
    make.deal(org, contact, name="Third", stage="qualified")
    assert column(make, "qualified") == ["Third", "Second", "First"]


def test_drop_between_two_cards(make):
    """[P2] a drop between two cards takes the midpoint and stays there"""
    org = make.org()
    contact = make.contact(org)
    a, b, c = (make.deal(org, contact, name=n) for n in ("A", "B", "C"))
    # Column is C, B, A (newest on top). Move C between B and A.
    moved = make.patch(f"/deals/{c['id']}", {"position": (b["position"] + a["position"]) / 2})
    assert moved["position"] == (b["position"] + a["position"]) / 2
    assert column(make, "new") == ["B", "C", "A"]


def test_close_positions_renumber(make, engine):
    """[P2] positions closer than 1e-6 renumber the column in the same transaction"""
    org = make.org()
    contact = make.contact(org)
    a, b, c = (make.deal(org, contact, name=n) for n in ("A", "B", "C"))
    # C=-1, B=0, A=1. Put A just above B.
    make.patch(f"/deals/{a['id']}", {"position": b["position"] - 1e-7})
    with engine.connect() as conn:
        positions = conn.execute(
            select(deals.c.name, deals.c.position).where(deals.c.stage == "new").order_by(deals.c.position)
        ).all()
    assert [(r.name, r.position) for r in positions] == [("C", 1.0), ("A", 2.0), ("B", 3.0)]


def test_move_to_another_open_stage_at_position(make):
    """[P2] a move to another open stage lands at the position sent, or the top when none is sent"""
    org = make.org()
    contact = make.contact(org)
    x = make.deal(org, contact, name="X", stage="proposal")
    y = make.deal(org, contact, name="Y", stage="proposal")
    mover = make.deal(org, contact, name="Mover")
    make.patch(f"/deals/{mover['id']}", {"stage": "proposal", "position": (y["position"] + x["position"]) / 2})
    assert column(make, "proposal") == ["Y", "Mover", "X"]
    other = make.deal(org, contact, name="Other")
    make.patch(f"/deals/{other['id']}", {"stage": "proposal"})
    assert column(make, "proposal") == ["Other", "Y", "Mover", "X"]


def test_position_ignored_for_won_and_lost(make):
    """[P2] a position sent with Won or Lost is ignored"""
    deal = make.deal()
    before = deal["position"]
    after = make.patch(f"/deals/{deal['id']}", {"stage": "won", "position": 99.0})
    assert after["position"] == before
    after = make.patch(f"/deals/{deal['id']}", {"position": 42.0})
    assert after["position"] == before


def test_won_and_lost_by_close_date(make):
    """[P2] Won and Lost list by close date, newest first"""
    org = make.org()
    contact = make.contact(org)
    make.deal(org, contact, name="Older", stage="won", close_date="2026-09-01")
    make.deal(org, contact, name="Newest", stage="won", close_date="2026-12-01")
    make.deal(org, contact, name="Middle", stage="won", close_date="2026-11-01")
    assert column(make, "won") == ["Newest", "Middle", "Older"]
    names = [d["name"] for d in make.get("/deals?limit=100")["data"]]
    assert names[-3:] == ["Newest", "Middle", "Older"]
