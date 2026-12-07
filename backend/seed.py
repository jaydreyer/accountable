"""The sample data (G3), built from a fixed random seed with dates relative to today.

`uv run python -m backend.seed` loads it into the database at ACCOUNTABLE_DB_PATH (or the default),
then runs the seed's own checks. `npm run seed` wraps this with a confirmation and a backup (X3).
"""

import random
import sys
from datetime import date, datetime, time, timedelta, timezone

from sqlalchemy import Connection, func, select

from . import stages as st
from .ids import new_id

SEED = 20261206

ORGANIZATIONS = [
    ("Corvid Software", "Software", "https://corvid.example", "Fast-moving team; decisions sit with the CTO."),
    ("Lumen Analytics", "Software", "https://lumen-analytics.example", None),
    ("Summit Ridge Manufacturing", "Manufacturing", "https://summitridge.example", "Three plants in the Midwest."),
    ("Keystone Fabrication", "Manufacturing", "https://keystonefab.example", None),
    ("Brightwater Health", "Healthcare", "https://brightwater.example", "Procurement needs security review first."),
    ("Cedar Valley Clinics", "Healthcare", "https://cedarvalley.example", None),
    ("Harbor & Pine Retail", "Retail", "https://harborpine.example", "Twelve stores, growing online."),
    ("Maple Street Outfitters", "Retail", "https://maplestreet.example", None),
    ("Northwind Logistics", "Logistics", "https://northwind.example", "Prefers calls on Tuesdays."),
    ("Bluewater Freight", "Logistics", "https://bluewaterfreight.example", None),
    ("Ledgerline Advisory", "Professional services", "https://ledgerline.example", "Long-standing customer."),
    ("Oakmont Legal Partners", "Professional services", "https://oakmontlegal.example", None),
]

# (first name, last name, job title, organization index)
CONTACTS = [
    ("Elena", "Voss", "CTO", 0), ("Samir", "Haddad", "VP Engineering", 0), ("Grace", "Liu", "Procurement Lead", 0),
    ("Owen", "Brandt", "Head of Data", 1), ("Nadia", "Petrova", "COO", 1), ("Leo", "Marchetti", "Analytics Manager", 1),
    ("Tom", "Hale", "Plant Director", 2), ("Rosa", "Delgado", "Operations Manager", 2),
    ("Victor", "Nguyen", "IT Director", 2), ("Hannah", "Weber", "Finance Director", 2),
    ("Dana", "Shah", "Operations Director", 3), ("Mike", "O'Connell", "Shop Floor Manager", 3),
    ("Irene", "Kowalski", "Purchasing Manager", 3),
    ("Ana", "Kim", "Chief Medical Officer", 4), ("Ben", "Carter", "IT Security Lead", 4),
    ("Lucia", "Romero", "Practice Manager", 4), ("Kwame", "Mensah", "CFO", 4),
    ("Sofia", "Lindqvist", "Clinic Director", 5), ("James", "Whitfield", "IT Manager", 5),
    ("Mei", "Tanaka", "Operations Lead", 5),
    ("Jordan", "Lee", "Head of Retail Ops", 6), ("Chloe", "Dubois", "E-commerce Manager", 6),
    ("Ravi", "Patel", "Store Systems Lead", 6), ("Emma", "Fischer", "Merchandising Director", 6),
    ("Noah", "Becker", "Owner", 7), ("Isabel", "Santos", "Store Manager", 7), ("Aaron", "Cole", "Finance Manager", 7),
    ("Marcus", "Reed", "Head of Operations", 8), ("Priscilla", "Grant", "Fleet Manager", 8),
    ("Tariq", "Aziz", "IT Director", 8), ("Julia", "Novak", "Logistics Analyst", 8),
    ("Henry", "Okoro", "Managing Director", 9), ("Lena", "Hartmann", "Operations Manager", 9),
    ("Carlos", "Ruiz", "Dispatch Lead", 9),
    ("Priya", "Okafor", "Managing Partner", 10), ("Daniel", "Byrne", "Practice Lead", 10),
    ("Fatima", "Rahman", "Office Manager", 10),
    ("William", "Ashford", "Senior Partner", 11), ("Claire", "Moreau", "Legal Operations Manager", 11),
    ("Ethan", "Park", "IT Coordinator", 11),
]

# Open deals: (name, organization index, stage, value in dollars, late?)
OPEN_DEALS = [
    ("Fleet telematics pilot", 8, "new", 42_000, False),
    ("Clinic scheduling rollout", 4, "new", 68_500, False),
    ("Point-of-sale refresh", 6, "new", 91_000, False),
    ("Annual support renewal", 3, "new", 18_000, False),
    ("Data warehouse audit", 10, "new", 24_500, True),
    ("ERP integration", 2, "qualified", 135_000, False),
    ("Route optimization", 8, "qualified", 57_000, False),
    ("Patient portal redesign", 4, "qualified", 112_000, False),
    ("Inventory analytics", 6, "qualified", 38_000, True),
    ("Security review", 0, "qualified", 29_000, False),
    ("Warehouse sensors, phase 2", 3, "proposal", 184_000, False),
    ("Compliance reporting suite", 10, "proposal", 76_000, False),
    ("Developer platform license", 0, "proposal", 148_000, False),
    ("Loyalty program build", 6, "proposal", 64_000, True),
    ("Multi-site rollout", 2, "negotiation", 226_000, False),
    ("Telehealth expansion", 4, "negotiation", 97_000, False),
    ("Carrier portal", 8, "negotiation", 52_000, False),
]

# Won deals, one closing in each of the last 12 months: (name, organization index, value, months ago)
WON_DEALS = [
    ("Cloud migration", 0, 118_000, 0),
    ("Shop floor tablets", 3, 46_000, 1),
    ("Advisory retainer 2027", 10, 36_000, 2),
    ("Staff training program", 4, 12_500, 3),
    ("Analytics dashboard build", 1, 87_000, 4),
    ("Freight tracking integration", 9, 64_000, 5),
    ("Store traffic sensors", 7, 23_000, 6),
    ("Contract review automation", 11, 41_000, 7),
    ("Patient intake kiosks", 5, 155_000, 8),
    ("Quality inspection system", 2, 210_000, 9),
    ("Data platform migration", 1, 98_000, 10),
    ("E-commerce replatform", 7, 72_000, 11),
]

# Lost deals: (name, organization index, value, months ago, furthest stage before Lost)
LOST_DEALS = [
    ("Self-checkout kiosk pilot", 6, 33_000, 1, "proposal"),
    ("Freight API", 8, 21_000, 2, "qualified"),
    ("Plant energy audit", 2, 44_000, 3, "negotiation"),
    ("Telemedicine pilot", 5, 58_000, 5, "new"),
    ("Cold-chain monitoring", 9, 115_000, 8, "proposal"),
    ("Litigation support portal", 11, 9_000, 10, "qualified"),
]

CALLS = [
    "Call about rollout dates", "Discovery call with {first}", "Checked in on budget timing",
    "Walked {first} through pricing", "Call to review the pilot results", "Quick call about contract terms",
    "Call with {first} about onboarding", "Talked through integration questions",
]
EMAILS = [
    "Sent security questionnaire to {first}", "Emailed a recap of our last meeting", "Sent proposal draft to {first}",
    "Emailed pricing options", "Sent two case studies", "Shared the implementation timeline",
    "Emailed contract redlines",
]
NOTES = [
    "Budget approved for Q1, waiting on procurement", "{first} prefers calls on Tuesdays",
    "Legal review expected to take two weeks", "Competitor quoted lower; we lead on support",
    "Decision moved to next quarter", "Champion is {first}; finance signs off",
    "Asked for references in their industry",
]
TASKS = [
    "Send revised quote", "Call about budget sign-off", "Prepare for negotiation call", "Email two case studies",
    "Check legal review status", "Book onsite demo", "Follow up on security review",
    "Confirm pilot success criteria", "Send renewal paperwork", "Chase signed order form",
    "Share updated timeline", "Schedule kickoff call", "Send reference contacts", "Confirm budget owner",
]

ACTIVITY_COUNT = 120
FOLLOW_UPS = {"overdue": 3, "this_week": 5, "later": 6, "done": 8}


def _utc(day: date, hour: int, minute: int) -> datetime:
    """A local date and time as naive UTC, the way timestamps are stored."""
    local = datetime.combine(day, time(hour, minute)).astimezone()
    return local.astimezone(timezone.utc).replace(tzinfo=None)


def _months_back(today: date, months: int, day: int) -> date:
    year, month = today.year, today.month - months
    while month <= 0:
        month += 12
        year -= 1
    result = date(year, month, min(day, 28))
    return min(result, today)


def _domain(website: str) -> str:
    return website.removeprefix("https://")


def build(today: date) -> dict[str, list[dict]]:
    """Every sample row, ready to insert. Same `today`, same data."""
    rng = random.Random(SEED)
    id_rng = random.Random(SEED + 1)

    orgs = []
    for name, industry, website, notes in ORGANIZATIONS:
        stamp = _utc(today - timedelta(days=rng.randint(200, 400)), 9, 0)
        orgs.append(
            {"id": new_id("org", id_rng), "name": name, "website": website, "industry": industry, "notes": notes,
             "created_at": stamp, "updated_at": stamp}
        )

    contacts = []
    for i, (first, last, title, org_index) in enumerate(CONTACTS):
        org = orgs[org_index]
        stamp = _utc(today - timedelta(days=rng.randint(150, 380)), 10, 0)
        handle = f"{first}.{last}".lower().replace("'", "")
        contacts.append(
            {"id": new_id("con", id_rng), "first_name": first, "last_name": last,
             "email": f"{handle}@{_domain(org['website'])}", "phone": f"+1 555 01{i:02d} {rng.randint(1000, 9999)}",
             "job_title": title, "organization_id": org["id"], "status": "lead",
             "created_at": stamp, "updated_at": stamp}
        )
    by_org = {o["id"]: [c for c in contacts if c["organization_id"] == o["id"]] for o in orgs}

    deals: list[dict] = []
    activities: list[dict] = []
    spans: dict[str, tuple[date, date]] = {}

    def add_deal(name, org_index, stage, dollars, close_date, start, path):
        org = orgs[org_index]
        contact = rng.choice(by_org[org["id"]])
        deal_id = new_id("deal", id_rng)
        created = _utc(start, 9, 0)
        end = close_date if not st.is_open(stage) else min(today - timedelta(days=rng.randint(1, 6)), today)
        end = max(end, start + timedelta(days=len(path)))
        last_change = created
        steps = len(path) - 1
        for i in range(steps):
            when_day = start + (end - start) * (i + 1) / steps
            if i == steps - 1:
                when_day = end
            hour = 8 if when_day >= today else rng.randint(9, 16)
            when = _utc(when_day, hour, rng.randint(0, 59))
            last_change = when
            activities.append(
                {"id": new_id("act", id_rng), "type": "stage_change", "contact_id": contact["id"], "deal_id": deal_id,
                 "description": f"Moved from {st.label(path[i])} to {st.label(path[i + 1])}",
                 "occurred_at": when, "follow_up_date": None, "is_follow_up_done": False,
                 "from_stage": path[i], "to_stage": path[i + 1], "created_at": when, "updated_at": when}
            )
        deals.append(
            {"id": deal_id, "name": name, "organization_id": org["id"], "main_contact_id": contact["id"],
             "stage": stage, "value_cents": dollars * 100, "probability": st.default_probability(stage),
             "close_date": close_date, "position": 0.0, "stage_changed_at": last_change,
             "created_at": created, "updated_at": last_change}
        )
        spans[deal_id] = (start, min(end, today))
        return contact

    open_stage_ids = list(st.OPEN_STAGES)
    for name, org_index, stage, dollars, late in OPEN_DEALS:
        close = today - timedelta(days=rng.randint(3, 18)) if late else today + timedelta(days=rng.randint(7, 115))
        start = today - timedelta(days=rng.randint(20, 90))
        path = open_stage_ids[: open_stage_ids.index(stage) + 1]
        add_deal(name, org_index, stage, dollars, close, start, path)

    for name, org_index, dollars, months_ago in WON_DEALS:
        close = _months_back(today, months_ago, rng.randint(3, 27))
        start = close - timedelta(days=rng.randint(30, 80))
        contact = add_deal(name, org_index, "won", dollars, close, start, [*open_stage_ids, "won"])
        contact["status"] = "customer"

    for name, org_index, dollars, months_ago, furthest in LOST_DEALS:
        close = _months_back(today, months_ago, rng.randint(3, 27))
        start = close - timedelta(days=rng.randint(25, 70))
        path = [*open_stage_ids[: open_stage_ids.index(furthest) + 1], "lost"]
        add_deal(name, org_index, "lost", dollars, close, start, path)

    # Positions: 1, 2, 3… within each open column, in the order above.
    for stage in st.OPEN_STAGES:
        for position, deal in enumerate((d for d in deals if d["stage"] == stage), start=1):
            deal["position"] = float(position)

    # Statuses: customers from won deals above; the rest a mix of leads and qualified, plus a few customers.
    others = [c for c in contacts if c["status"] != "customer"]
    for i, contact in enumerate(others):
        contact["status"] = ("lead", "qualified", "lead", "qualified", "customer")[i % 5]

    # Notes, calls and emails.
    open_deals = [d for d in deals if st.is_open(d["stage"])]
    contact_by_id = {c["id"]: c for c in contacts}
    plan = (
        ["overdue"] * FOLLOW_UPS["overdue"]
        + ["this_week"] * FOLLOW_UPS["this_week"]
        + ["later"] * FOLLOW_UPS["later"]
        + ["done"] * FOLLOW_UPS["done"]
    )
    plan += [None] * (ACTIVITY_COUNT - len(plan))
    for i, kind in enumerate(plan):
        activity_type = ("call", "email", "note")[i % 3]
        follow_up = None
        done = False
        if kind is None:
            if rng.random() < 0.7:
                deal = rng.choice(deals)
                start, end = spans[deal["id"]]
                day = start + timedelta(days=rng.randint(0, max((end - start).days, 0)))
                deal_id, contact_id = deal["id"], deal["main_contact_id"]
            else:
                deal_id, contact_id = None, rng.choice(contacts)["id"]
                day = today - timedelta(days=rng.randint(1, 150))
            template = {"call": CALLS, "email": EMAILS, "note": NOTES}[activity_type]
            description = rng.choice(template)
        else:
            if rng.random() < 0.6:
                deal = rng.choice(open_deals)
                deal_id, contact_id = deal["id"], deal["main_contact_id"]
            else:
                deal_id, contact_id = None, rng.choice(contacts)["id"]
            description = TASKS[i % len(TASKS)]
            if kind == "overdue":
                follow_up = today - timedelta(days=rng.randint(1, 7))
                day = follow_up - timedelta(days=rng.randint(2, 8))
            elif kind == "this_week":
                follow_up = today + timedelta(days=rng.randint(0, 6))
                day = today - timedelta(days=rng.randint(1, 6))
            elif kind == "later":
                follow_up = today + timedelta(days=rng.randint(10, 45))
                day = today - timedelta(days=rng.randint(1, 10))
            else:
                follow_up = today - timedelta(days=rng.randint(5, 60))
                day = follow_up - timedelta(days=rng.randint(2, 7))
                done = True
        day = min(day, today - timedelta(days=1))
        first = contact_by_id[contact_id]["first_name"]
        when = _utc(day, rng.randint(9, 17), rng.randint(0, 59))
        activities.append(
            {"id": new_id("act", id_rng), "type": activity_type, "contact_id": contact_id, "deal_id": deal_id,
             "description": description.format(first=first), "occurred_at": when, "follow_up_date": follow_up,
             "is_follow_up_done": done, "from_stage": None, "to_stage": None, "created_at": when, "updated_at": when}
        )

    return {"organizations": orgs, "contacts": contacts, "deals": deals, "activities": activities}


def check(conn: Connection, today: date) -> list[str]:
    """The seed's own checks. Returns a list of problems; empty means it looks right."""
    from .db import activities, contacts, deals, organizations

    problems = []

    def count(table, *where):
        return conn.execute(select(func.count()).select_from(table).where(*where)).scalar()

    if not 10 <= count(organizations) <= 14:
        problems.append("about 12 organizations")
    if not 35 <= count(contacts) <= 45:
        problems.append("about 40 contacts")
    if not 30 <= count(deals) <= 40:
        problems.append("about 35 deals")
    if not 100 <= count(activities, activities.c.type != "stage_change") <= 140:
        problems.append("about 120 notes, calls and emails")
    industries = set(conn.execute(select(organizations.c.industry)).scalars())
    if len(industries) < 6:
        problems.append("six industries")
    if set(conn.execute(select(contacts.c.status)).scalars()) != {"lead", "qualified", "customer"}:
        problems.append("all three contact statuses")
    rows = conn.execute(select(deals)).all()
    if {r.stage for r in rows} != set(st.STAGE_IDS):
        problems.append("deals at every stage")
    if any(not 500_000 <= r.value_cents <= 25_000_000 for r in rows):
        problems.append("values from $5,000 to $250,000")
    late = [r for r in rows if st.is_open(r.stage) and r.close_date < today]
    if not 3 <= len(late) <= 4:
        problems.append("3–4 late open deals")
    horizon = today + timedelta(days=123)
    if any(st.is_open(r.stage) and r.close_date >= today and r.close_date > horizon for r in rows):
        problems.append("open close dates within 4 months")
    contact_org = dict(conn.execute(select(contacts.c.id, contacts.c.organization_id)).all())
    if any(contact_org.get(r.main_contact_id) != r.organization_id for r in rows):
        problems.append("every main contact in the deal's organization")
    closed_months = {(r.close_date.year, r.close_date.month) for r in rows if not st.is_open(r.stage)}
    for back in range(12):
        m = _months_back(today, back, 1)
        if (m.year, m.month) not in closed_months:
            problems.append(f"won or lost deals in {m:%B %Y}")
    a = activities.c
    if count(activities, a.follow_up_date < today, a.is_follow_up_done.is_(False)) == 0:
        problems.append("overdue follow-ups")
    if count(activities, a.follow_up_date >= today, a.follow_up_date <= today + timedelta(days=7), a.is_follow_up_done.is_(False)) == 0:
        problems.append("follow-ups due this week")
    if count(activities, a.follow_up_date > today + timedelta(days=7)) == 0:
        problems.append("later follow-ups")
    if count(activities, a.is_follow_up_done.is_(True)) == 0:
        problems.append("done follow-ups")
    for r in rows:
        last = conn.execute(
            select(a.to_stage).where(a.deal_id == r.id, a.type == "stage_change").order_by(a.occurred_at.desc()).limit(1)
        ).scalar()
        if (last or "new") != r.stage:
            problems.append(f"history of {r.name} ends at its stage")
    return problems


def main() -> None:
    from . import clock, config
    from .db import SchemaMismatchError, check_schema, make_engine, reset_schema
    from .services.sample_data import load_sample_data

    path = config.db_path()
    engine = make_engine(path)
    try:
        check_schema(engine)
    except SchemaMismatchError:
        reset_schema(engine)
    today = clock.today()
    with engine.begin() as conn:
        load_sample_data(conn, today)
        problems = check(conn, today)
    engine.dispose()
    if problems:
        print("The sample data loaded, but these checks failed: " + "; ".join(problems), file=sys.stderr)
        sys.exit(1)
    print(f"Loaded the sample data into {path}.")


if __name__ == "__main__":
    main()
