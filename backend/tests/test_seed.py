from datetime import timedelta

from sqlalchemy import func, select

from backend import stages as st
from backend.db import activities, check_schema, contacts, deals, make_engine, organizations
from backend.seed import build, check
from backend.services.sample_data import load_sample_data

from .conftest import TODAY


def loaded(db_path):
    engine = make_engine(db_path)
    check_schema(engine)
    with engine.begin() as conn:
        load_sample_data(conn, TODAY)
    return engine


def test_loads_and_passes_its_checks(db_path):
    """[G3] the sample data loads into an empty database and passes all of the seed's own checks"""
    engine = loaded(db_path)
    with engine.connect() as conn:
        assert check(conn, TODAY) == []
    engine.dispose()


def test_spread(db_path):
    """[G3] counts near the spec's, every industry, status and stage, values in range, late deals and follow-ups"""
    engine = loaded(db_path)
    with engine.connect() as conn:
        n = lambda t, *w: conn.execute(select(func.count()).select_from(t).where(*w)).scalar()  # noqa: E731
        assert n(organizations) == 12 and n(contacts) == 40 and n(deals) == 35
        assert n(activities, activities.c.type != "stage_change") == 120
        assert len(set(conn.execute(select(organizations.c.industry)).scalars())) == 6
        assert set(conn.execute(select(contacts.c.status)).scalars()) == {"lead", "qualified", "customer"}
        rows = conn.execute(select(deals)).all()
    assert {r.stage for r in rows} == set(st.STAGE_IDS)
    assert all(500_000 <= r.value_cents <= 25_000_000 for r in rows)
    late = [r for r in rows if st.is_open(r.stage) and r.close_date < TODAY]
    assert 3 <= len(late) <= 4
    upcoming = [r for r in rows if st.is_open(r.stage) and r.close_date >= TODAY]
    assert all(r.close_date <= TODAY + timedelta(days=123) for r in upcoming)
    engine.dispose()


def test_deterministic():
    """[G3] two runs with the same today give the same data"""
    assert build(TODAY) == build(TODAY)


def test_dates_follow_today():
    """[G3] dates are relative to the day the data is made"""
    later = build(TODAY + timedelta(days=100))
    now = build(TODAY)
    assert later["deals"][0]["close_date"] == now["deals"][0]["close_date"] + timedelta(days=100)
