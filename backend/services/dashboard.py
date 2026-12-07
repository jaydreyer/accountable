"""Dashboard figures DB1–DB6, worked out from calendar dates and the `today` the browser sends."""

from datetime import date, timedelta

from sqlalchemy import Connection, select

from .. import stages as st
from ..db import activities, deals
from . import activities as activity_service
from .common import money
from .deals import expected_cents

FUNNEL_STAGES = ("new", "qualified", "proposal", "negotiation", "won")
WIN_RATE_DAYS = 90


def _month_start(day: date, months_back: int = 0) -> date:
    year, month = day.year, day.month - months_back
    while month <= 0:
        month += 12
        year -= 1
    return date(year, month, 1)


def _month_key(day: date) -> str:
    return f"{day.year:04d}-{day.month:02d}"


def _pct(part: float, whole: float) -> float | None:
    return None if not whole else round(part / whole * 100, 1)


def furthest_stage_index(current_stage: str, history: list[tuple[str | None, str | None]]) -> int:
    """How far a deal got along New → Won, or -1 if it never reached the funnel.

    Open stages count from the stage-change history as well as the current stage, so a lost
    deal counts up to the furthest stage it reached and a deal moved backwards keeps its
    furthest stage. Won counts only for deals that are won now.
    """
    reached = -1
    if current_stage != "lost":
        reached = st.ORDER[current_stage]
    for from_stage, to_stage in history:
        for stage in (from_stage, to_stage):
            if stage and st.is_open(stage):
                reached = max(reached, st.ORDER[stage])
    return reached


def metrics(conn: Connection, today: date) -> dict:
    d = deals.c
    rows = conn.execute(select(d.id, d.stage, d.value_cents, d.probability, d.close_date)).all()

    open_rows = [r for r in rows if st.is_open(r.stage)]
    open_value = sum(r.value_cents for r in open_rows)
    open_expected = sum(expected_cents(r.value_cents, r.probability) for r in open_rows)

    this_month = _month_key(today)
    last_month = _month_key(_month_start(today, 1))
    won = [r for r in rows if r.stage == "won"]
    lost = [r for r in rows if r.stage == "lost"]
    won_this = [r for r in won if _month_key(r.close_date) == this_month]
    won_last = [r for r in won if _month_key(r.close_date) == last_month]
    revenue_this = sum(r.value_cents for r in won_this)
    revenue_last = sum(r.value_cents for r in won_last)
    change = None if not revenue_last else round((revenue_this - revenue_last) / revenue_last * 100, 1)

    window_start = today - timedelta(days=WIN_RATE_DAYS)
    in_window = lambda r: window_start < r.close_date <= today  # noqa: E731
    won_90 = sum(1 for r in won if in_window(r))
    lost_90 = sum(1 for r in lost if in_window(r))

    months = []
    for back in range(11, -1, -1):
        key = _month_key(_month_start(today, back))
        months.append(
            {
                "month": key,
                "revenue_won": money(sum(r.value_cents for r in won if _month_key(r.close_date) == key)),
                "won_count": sum(1 for r in won if _month_key(r.close_date) == key),
                "lost_count": sum(1 for r in lost if _month_key(r.close_date) == key),
            }
        )

    history: dict[str, list] = {}
    for h in conn.execute(
        select(activities.c.deal_id, activities.c.from_stage, activities.c.to_stage).where(
            activities.c.type == "stage_change", activities.c.deal_id.is_not(None)
        )
    ):
        history.setdefault(h.deal_id, []).append((h.from_stage, h.to_stage))
    reach = {r.id: furthest_stage_index(r.stage, history.get(r.id, [])) for r in rows}
    funnel = []
    previous_value = None
    for stage in FUNNEL_STAGES:
        index = st.ORDER[stage]
        members = [r for r in rows if reach[r.id] >= index]
        value = sum(r.value_cents for r in members)
        funnel.append(
            {
                "stage": stage,
                "deal_count": len(members),
                "value": money(value),
                "carried_pct": None if previous_value is None else _pct(value, previous_value),
            }
        )
        previous_value = value

    by_stage = []
    for stage in st.OPEN_STAGES:
        members = [r for r in open_rows if r.stage == stage]
        by_stage.append(
            {
                "stage": stage,
                "deal_count": len(members),
                "value": money(sum(r.value_cents for r in members)),
                "expected_revenue": money(sum(expected_cents(r.value_cents, r.probability) for r in members)),
            }
        )

    recent = conn.execute(activity_service._query().order_by(*activity_service.newest_first()).limit(10)).all()

    return {
        "today": today,
        "open_pipeline": {"value": money(open_value), "count": len(open_rows)},
        "expected_revenue": money(open_expected),
        "revenue_won_this_month": money(revenue_this),
        "revenue_won_last_month": money(revenue_last),
        "revenue_change_pct": change,
        "deals_won_this_month": len(won_this),
        "win_rate_90_days": _pct(won_90, won_90 + lost_90),
        "months": months,
        "funnel": funnel,
        "pipeline_by_stage": {
            "stages": by_stage,
            "total": {
                "deal_count": len(open_rows),
                "value": money(open_value),
                "expected_revenue": money(open_expected),
            },
        },
        "recent_activities": [activity_service.to_out(r) for r in recent],
    }
