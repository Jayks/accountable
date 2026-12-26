"""Sample data (R11), and `python -m backend.app.crm.seed` for `npm run seed`.

The data is made from a fixed random seed, so it is the same every time apart from its
dates, which are relative to today. Every random choice that depends on the date is
drawn as a fraction of one `random()` call, so the stream stays the same whatever day it is.
"""

import random
from datetime import date, datetime, time, timedelta

from sqlalchemy import Connection, Engine, insert

from backend.app.core import clock
from backend.app.core.db import make_engine, metadata
from backend.app.crm import stages
from backend.app.crm.tables import activities, contacts, deals, organizations, stage_changes

SEED = 20261226

ORGANIZATIONS = [
    ("Halcyon Bank", "Fintech"),
    ("Orbital Payments", "Fintech"),
    ("Brightline Health", "Healthcare"),
    ("Kestrel Clinics", "Healthcare"),
    ("Northwind Freight", "Logistics"),
    ("Bluewater Logistics", "Logistics"),
    ("Copperleaf Retail", "Retail"),
    ("Fieldstone Foods", "Retail"),
    ("Atlas Fabrication", "Manufacturing"),
    ("Ironbridge Tools", "Manufacturing"),
    ("Meridian Learning", "Education"),
    ("Vantage Schools", "Education"),
    ("Lumen Media", "Media"),
    ("Riverbend Studios", "Media"),
    ("Summit Legal", "Professional services"),
    ("Pinecrest Advisors", "Professional services"),
]
FIRST_NAMES = ["Priya", "Tom", "Elena", "Dana", "Aisha", "Leo", "Marcus", "Hannah", "Kenji", "Sofia", "Omar", "Grace", "Rafael", "Ingrid", "Noah", "Mei", "Callum", "Zara", "Jonas", "Lucia"]
LAST_NAMES = ["Raman", "Becker", "Ruiz", "Whitfield", "Okafor", "Marsh", "Lindqvist", "Tanaka", "Haddad", "Pereira", "Novak", "Fraser", "Mbeki", "Castillo", "Sorensen", "Patel", "Doyle", "Ferrari", "Kowalski", "Nguyen"]
JOB_TITLES = ["Chief Technology Officer", "Head of Operations", "IT Director", "Finance Director", "Procurement Manager", "VP Engineering", "Operations Manager", "Head of Data", "Chief Financial Officer", "Product Director", "Programme Manager", "Managing Partner"]
PRODUCTS = ["Data warehouse", "Fleet tracking", "Support plan", "Reporting module", "POS integration", "Patient portal", "Dealer portal", "Scheduling module", "Fraud analytics", "Compliance reporting", "Route optimisation", "Document workflow", "LMS integration", "Inventory sync", "Render farm", "E-billing", "Onboarding package", "Quality tracking", "Asset management", "Client reporting", "Ad operations", "Store operations", "Mobile app", "Loyalty platform"]
KINDS = ["migration", "upgrade", "renewal", "pilot", "rollout", "add-on", "expansion", "suite", "integration", "dashboards"]
LOST_REASONS = ["Chose a cheaper vendor", "Budget frozen until next year", "Went with an in-house build", "Project put on hold", "Lost to an incumbent supplier"]
NOTES = [
    "{first} wants single sign-on in the first phase",
    "Notes from the internal review of {deal}",
    "Budget for {deal} sits with finance",
    "Legal is reviewing the order form for {deal}",
    "{first} is our champion; the finance director signs off",
    "{first} says the data residency question is settled",
]
CALLS = [
    "Called {first} about {deal}",
    "Walked {first} through the pricing for {deal}",
    "Discovery call with {first} and the team",
    "Checked in with {first} on timing for {deal}",
]
EMAILS = [
    "Sent the revised proposal for {deal} to {first}",
    "Emailed {first} the security questionnaire",
    "Sent {first} the case study and references",
    "Followed up with {first} on the order form",
]
FOLLOW_UPS = [
    "Book the technical review with IT",
    "Send revised pricing for the 3-year term",
    "Chase the signed order form",
    "Return the security questionnaire",
    "Call about renewal terms and discount",
    "Share the implementation plan",
    "Confirm the pilot success criteria",
    "Introduce the support lead",
    "Send the data processing agreement",
    "Check budget approval timing",
    "Schedule the executive demo",
    "Send references from similar customers",
]
OVERDUE, UPCOMING, DONE = 4, 8, 14
LATE_OPEN = 4


def _month_start(d: date, back: int) -> date:
    index = d.year * 12 + d.month - 1 - back
    return date(index // 12, index % 12 + 1, 1)


def build(today: date, now: datetime, seed: int = SEED) -> dict[str, list[dict]]:
    """All sample rows, as dicts, with ids assigned from 1."""
    rng = random.Random(seed)

    def rint(lo: int, hi: int) -> int:
        return lo + int(rng.random() * (hi - lo + 1))  # one draw whatever the range

    def at(d: date) -> datetime:
        moment = datetime.combine(d, time(9, 0)) + timedelta(minutes=rint(0, 480))
        return min(moment, now - timedelta(minutes=rint(5, 60)))

    def days_ago(n: int) -> date:
        return today - timedelta(days=n)

    # Organizations
    org_rows = []
    for i, (name, industry) in enumerate(ORGANIZATIONS, start=1):
        created = at(days_ago(rint(200, 420)))
        slug = name.lower().replace(" ", "")
        org_rows.append(
            {"id": i, "name": name, "website": f"https://www.{slug}.example", "industry": industry, "notes": None, "created_at": created, "updated_at": created, "_slug": slug}
        )

    # Contacts: 2 to 5 per organization, plus 2 with no organization
    counts = [2] * 4 + [4] * 4 + [3] * 8
    rng.shuffle(counts)
    pairs = [(f, l) for f in FIRST_NAMES for l in LAST_NAMES]
    names = rng.sample(pairs, 50)
    statuses = ["lead"] * 20 + ["qualified"] * 13 + ["customer"] * 17
    rng.shuffle(statuses)
    owners = [org["id"] for org, n in zip(org_rows, counts) for _ in range(n)] + [None, None]
    contact_rows = []
    for i, (owner, (first, last), status) in enumerate(zip(owners, names, statuses), start=1):
        slug = org_rows[owner - 1]["_slug"] + ".example" if owner else "mail.example"
        created = at(days_ago(rint(100, 400)))
        contact_rows.append(
            {
                "id": i,
                "name": f"{first} {last}",
                "email": f"{first.lower()}.{last.lower()}@{slug}",
                "phone": f"+1 (415) 555-{rint(100, 199):04d}",
                "job_title": JOB_TITLES[rint(0, len(JOB_TITLES) - 1)],
                "organization_id": owner,
                "status": status,
                "created_at": created,
                "updated_at": created,
            }
        )
    by_org: dict[int, list[dict]] = {}
    for c in contact_rows:
        if c["organization_id"]:
            by_org.setdefault(c["organization_id"], []).append(c)

    # Deals: 20 open (4 late), 18 won, 7 lost
    open_stage_order = stages.OPEN_KEYS
    specs = []
    for stage in open_stage_order:
        specs += [{"stage": stage} for _ in range(5)]
    # The late ones are not in New: make them the first of Qualified, Proposal, Proposal, Negotiation.
    late_positions = {5, 10, 11, 15}
    for i, spec in enumerate(specs):
        spec["late"] = i in late_positions
    won_months = list(range(12)) + [rint(0, 11) for _ in range(6)]
    for back in won_months:
        specs.append({"stage": "won", "back": back})
    lost_offsets = [rint(5, 80) for _ in range(3)] + [rint(100, 320) for _ in range(4)]
    for k, offset in enumerate(lost_offsets):
        specs.append({"stage": "lost", "ago": offset, "reason": LOST_REASONS[rint(0, len(LOST_REASONS) - 1)] if k % 7 not in (2, 5) else None})
    rng.shuffle(specs)

    combos = [(p, k) for p in PRODUCTS for k in KINDS]
    deal_names = [f"{p} {k}" for p, k in rng.sample(combos, len(specs))]

    deal_rows, change_rows = [], []
    for i, (spec, name) in enumerate(zip(specs, deal_names), start=1):
        stage = spec["stage"]
        org = org_rows[rint(0, len(org_rows) - 1) % len(org_rows)]
        contact = by_org[org["id"]][rint(0, len(by_org[org["id"]]) - 1)]
        value = (5000 + int(rng.random() ** 2 * 195000)) // 500 * 500  # mostly modest, a few large
        if stage == "won":
            back = spec["back"]
            if back == 0:
                close = _month_start(today, 0) + timedelta(days=rint(1, today.day) - 1)
            else:
                close = _month_start(today, back) + timedelta(days=rint(1, 28) - 1)
        elif stage == "lost":
            close = days_ago(spec["ago"])
        elif spec["late"]:
            close = days_ago(rint(3, 30))
        else:
            close = today + timedelta(days=rint(5, 120))

        # The path the deal took, and the date of each step
        if stage == "won":
            path = open_stage_order + ["won"]
        elif stage == "lost":
            path = open_stage_order[: rint(0, 3) + 1] + ["lost"]
        else:
            path = open_stage_order[: open_stage_order.index(stage) + 1]
        steps = list(zip(path, path[1:]))
        step_dates: list[date] = []
        if steps:
            # Closed deals end on their close date; open ones moved recently, but never after a (late) close date.
            last = close if stage in ("won", "lost") else min(days_ago(rint(1, 35)), close)
            for _ in steps:
                step_dates.append(last)
                last = last - timedelta(days=rint(3, 25))
            step_dates.reverse()
        first_date = step_dates[0] if step_dates else days_ago(rint(30, 90))
        created = at(first_date - timedelta(days=rint(1, 15))) if steps else at(first_date)
        reason = spec.get("reason")
        for (frm, to), when in zip(steps, step_dates):
            change_rows.append(
                {"deal_id": i, "from_stage": frm, "to_stage": to, "lost_reason": reason if to == "lost" else None, "changed_at": at(when)}
            )
        deal_rows.append(
            {
                "id": i,
                "name": name,
                "organization_id": org["id"],
                "contact_id": contact["id"],
                "stage": stage,
                "value": value,
                "probability": stages.usual_probability(stage),
                "close_date": close,
                "lost_reason": reason if stage == "lost" else None,
                "position": 0,
                "created_at": created,
                "updated_at": created,
            }
        )

    # Starting card order (R11.3): soonest close first in open stages, newest first in Won and Lost
    for key in stages.BY_KEY:
        column = [d for d in deal_rows if d["stage"] == key]
        column.sort(key=lambda d: (d["close_date"], d["id"]) if stages.is_open(key) else (-d["close_date"].toordinal(), d["id"]))
        for position, d in enumerate(column):
            d["position"] = position
    for n, c in enumerate(change_rows, start=1):
        c["id"] = n

    # Activities: 150, with follow-ups
    first_name = {c["id"]: c["name"].split()[0] for c in contact_rows}
    deal_by_id = {d["id"]: d for d in deal_rows}
    activity_rows = []

    def describe(kind: str, deal: dict | None, contact: dict | None) -> str:
        pool = {"note": NOTES, "call": CALLS, "email": EMAILS}[kind]
        template = pool[rint(0, len(pool) - 1)]
        return template.format(first=first_name[contact["id"]] if contact else "the team", deal=deal["name"].lower() if deal else "the account")

    def add(kind, description, occurred, contact, deal, follow=None, done=False):
        activity_rows.append(
            {
                "type": kind,
                "description": description,
                "occurred_at": occurred,
                "contact_id": contact["id"] if contact else None,
                "deal_id": deal["id"] if deal else None,
                "follow_up_date": follow,
                "follow_up_done": done,
                "created_at": occurred,
                "updated_at": occurred,
            }
        )

    follow_texts = FOLLOW_UPS[:]
    rng.shuffle(follow_texts)
    old_enough = [d for d in deal_rows if stages.is_open(d["stage"]) and d["created_at"].date() <= days_ago(26)] or deal_rows
    special = [(True, k) for k in range(OVERDUE)] + [(False, k) for k in range(UPCOMING)]
    for n, (overdue, _) in enumerate(special):
        deal = old_enough[rint(0, len(old_enough) - 1)]
        contact = contact_rows[deal["contact_id"] - 1]
        kind = ["note", "call", "email"][rint(0, 2)]
        if overdue:
            occurred_day = days_ago(rint(10, 25))
            follow = occurred_day + timedelta(days=rint(3, 9))
        else:
            occurred_day = days_ago(rint(1, 8))
            follow = today + timedelta(days=rint(1, 14))
        add(kind, follow_texts[n % len(follow_texts)], at(occurred_day), contact, deal, follow)

    base_total = 150 - len(special)
    base_start = len(activity_rows)
    for _ in range(base_total):
        kind = ["note", "call", "note", "call", "email", "email"][rint(0, 5)]
        roll = rng.random()
        if roll < 0.70 or roll >= 0.85:
            deal = deal_rows[rint(0, len(deal_rows) - 1)]
            contact = contact_rows[deal["contact_id"] - 1] if roll < 0.70 else None
            low = max(deal["created_at"].date(), days_ago(364))
            high = min(deal["close_date"], today) if not stages.is_open(deal["stage"]) else today
            if low > high:
                low = high
            occurred_day = low + timedelta(days=int(rng.random() * ((high - low).days + 1)))
        else:
            deal, contact = None, contact_rows[rint(0, len(contact_rows) - 1)]
            occurred_day = days_ago(rint(0, 364))
        add(kind, describe(kind, deal, contact), at(occurred_day), contact, deal)
    for i in rng.sample(range(base_start, len(activity_rows)), DONE):
        row = activity_rows[i]
        row["follow_up_date"] = min(row["occurred_at"].date() + timedelta(days=rint(2, 10)), today)
        row["follow_up_done"] = True

    for n, a in enumerate(activity_rows, start=1):
        a["id"] = n

    _created_before_what_needs_them(org_rows, contact_rows, deal_rows, activity_rows)

    for row in org_rows:
        del row["_slug"]
    return {
        "organizations": org_rows,
        "contacts": contact_rows,
        "deals": deal_rows,
        "stage_changes": change_rows,
        "activities": activity_rows,
    }


def _created_before_what_needs_them(org_rows: list[dict], contact_rows: list[dict], deal_rows: list[dict], activity_rows: list[dict]) -> None:
    """Make every record exist before anything that refers to it.

    Creation times are drawn separately, so a deal could predate its organization, or an activity
    its contact. Parents are moved earlier, not children later: the children's dates carry the
    stage history and the dashboard figures. No random numbers are drawn here.
    """
    margin = timedelta(hours=1)
    orgs = {r["id"]: r for r in org_rows}
    people = {r["id"]: r for r in contact_rows}
    deal_by_id = {r["id"]: r for r in deal_rows}

    def before(row: dict, when: datetime) -> None:
        if row["created_at"] >= when:
            row["created_at"] = row["updated_at"] = when - margin

    for a in activity_rows:
        if a["contact_id"]:
            before(people[a["contact_id"]], a["occurred_at"])
        if a["deal_id"]:
            before(deal_by_id[a["deal_id"]], a["occurred_at"])
    for d in deal_rows:
        if d["contact_id"]:
            before(people[d["contact_id"]], d["created_at"])
        if d["organization_id"]:
            before(orgs[d["organization_id"]], d["created_at"])
    for c in contact_rows:
        if c["organization_id"]:
            before(orgs[c["organization_id"]], c["created_at"])


def load(conn: Connection) -> None:
    """Insert the sample data into empty tables."""
    data = build(clock.today(), clock.now())
    for table in (organizations, contacts, deals, stage_changes, activities):
        conn.execute(insert(table), data[table.name])


def reset(engine: Engine) -> None:
    """Drop and re-create every table and reload, in one transaction (R1.3)."""
    with engine.begin() as conn:
        metadata.drop_all(conn)
        metadata.create_all(conn)
        load(conn)


if __name__ == "__main__":
    from backend.app.core import config

    engine = make_engine(config.db_path())
    reset(engine)
    engine.dispose()
    print("Sample data loaded.")
