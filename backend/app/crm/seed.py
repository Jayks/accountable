"""Sample data (R11), and `python -m backend.app.crm.seed` for `npm run seed`.

The data is made from a fixed random seed, so it is the same every time apart from its
dates, which are relative to today. Every random choice that depends on the date is
drawn as a fraction of one `random()` call, so the stream stays the same whatever day it is.
"""

import random
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from itertools import pairwise
from typing import TypedDict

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
FIRST_NAMES = [
    "Priya",
    "Tom",
    "Elena",
    "Dana",
    "Aisha",
    "Leo",
    "Marcus",
    "Hannah",
    "Kenji",
    "Sofia",
    "Omar",
    "Grace",
    "Rafael",
    "Ingrid",
    "Noah",
    "Mei",
    "Callum",
    "Zara",
    "Jonas",
    "Lucia",
]
LAST_NAMES = [
    "Raman",
    "Becker",
    "Ruiz",
    "Whitfield",
    "Okafor",
    "Marsh",
    "Lindqvist",
    "Tanaka",
    "Haddad",
    "Pereira",
    "Novak",
    "Fraser",
    "Mbeki",
    "Castillo",
    "Sorensen",
    "Patel",
    "Doyle",
    "Ferrari",
    "Kowalski",
    "Nguyen",
]
JOB_TITLES = [
    "Chief Technology Officer",
    "Head of Operations",
    "IT Director",
    "Finance Director",
    "Procurement Manager",
    "VP Engineering",
    "Operations Manager",
    "Head of Data",
    "Chief Financial Officer",
    "Product Director",
    "Programme Manager",
    "Managing Partner",
]
PRODUCTS = [
    "Data warehouse",
    "Fleet tracking",
    "Support plan",
    "Reporting module",
    "POS integration",
    "Patient portal",
    "Dealer portal",
    "Scheduling module",
    "Fraud analytics",
    "Compliance reporting",
    "Route optimisation",
    "Document workflow",
    "LMS integration",
    "Inventory sync",
    "Render farm",
    "E-billing",
    "Onboarding package",
    "Quality tracking",
    "Asset management",
    "Client reporting",
    "Ad operations",
    "Store operations",
    "Mobile app",
    "Loyalty platform",
]
KINDS = [
    "migration",
    "upgrade",
    "renewal",
    "pilot",
    "rollout",
    "add-on",
    "expansion",
    "suite",
    "integration",
    "dashboards",
]
LOST_REASONS = [
    "Chose a cheaper vendor",
    "Budget frozen until next year",
    "Went with an in-house build",
    "Project put on hold",
    "Lost to an incumbent supplier",
]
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
ACTIVITY_COUNT = 150
# The late deals are not in New: they are the first of Qualified, Proposal, Proposal, Negotiation.
LATE_POSITIONS = (5, 10, 11, 15)


class OrganizationRow(TypedDict):
    id: int
    name: str
    website: str
    industry: str
    notes: str | None
    created_at: datetime
    updated_at: datetime


class ContactRow(TypedDict):
    id: int
    name: str
    email: str
    phone: str
    job_title: str
    organization_id: int | None
    status: str
    created_at: datetime
    updated_at: datetime


class DealRow(TypedDict):
    id: int
    name: str
    organization_id: int
    contact_id: int
    stage: str
    value: int
    probability: int
    close_date: date
    lost_reason: str | None
    position: int
    created_at: datetime
    updated_at: datetime


class StageChangeRow(TypedDict):
    deal_id: int
    from_stage: str
    to_stage: str
    lost_reason: str | None
    changed_at: datetime
    id: int


class ActivityRow(TypedDict):
    type: str
    description: str
    occurred_at: datetime
    contact_id: int | None
    deal_id: int | None
    follow_up_date: date | None
    follow_up_done: bool
    created_at: datetime
    updated_at: datetime
    id: int


class SeedData(TypedDict):
    organizations: list[OrganizationRow]
    contacts: list[ContactRow]
    deals: list[DealRow]
    stage_changes: list[StageChangeRow]
    activities: list[ActivityRow]


@dataclass
class DealSpec:
    """What a sample deal will be, before its details are drawn."""

    stage: str
    late: bool = False
    back: int = 0  # Won: how many months before this one it closed
    ago: int = 0  # Lost: how many days ago it closed
    reason: str | None = None  # Lost: why


@dataclass
class _Draw:
    """The random choices for one build, and the dates they are relative to."""

    rng: random.Random
    today: date
    now: datetime

    def number(self, lo: int, hi: int) -> int:
        return lo + int(self.rng.random() * (hi - lo + 1))  # one draw whatever the range

    def pick[T](self, items: Sequence[T]) -> T:
        return items[self.number(0, len(items) - 1)]

    def at(self, d: date) -> datetime:
        moment = datetime.combine(d, time(9, 0)) + timedelta(minutes=self.number(0, 480))
        return min(moment, self.now - timedelta(minutes=self.number(5, 60)))

    def days_ago(self, n: int) -> date:
        return self.today - timedelta(days=n)


def _month_start(d: date, back: int) -> date:
    index = d.year * 12 + d.month - 1 - back
    return date(index // 12, index % 12 + 1, 1)


def _slug(name: str) -> str:
    return name.lower().replace(" ", "")


def build(today: date, now: datetime, seed: int = SEED) -> SeedData:
    """All sample rows, as dicts, with ids assigned from 1."""
    draw = _Draw(random.Random(seed), today, now)
    org_rows = _organizations(draw)
    contact_rows = _contacts(draw, org_rows)
    deal_rows, change_rows = _deals(draw, org_rows, contact_rows)
    activity_rows = _activities(draw, contact_rows, deal_rows)
    _created_before_what_needs_them(org_rows, contact_rows, deal_rows, activity_rows)
    return {
        "organizations": org_rows,
        "contacts": contact_rows,
        "deals": deal_rows,
        "stage_changes": change_rows,
        "activities": activity_rows,
    }


def _organizations(draw: _Draw) -> list[OrganizationRow]:
    rows: list[OrganizationRow] = []
    for i, (name, industry) in enumerate(ORGANIZATIONS, start=1):
        created = draw.at(draw.days_ago(draw.number(200, 420)))
        rows.append(
            {
                "id": i,
                "name": name,
                "website": f"https://www.{_slug(name)}.example",
                "industry": industry,
                "notes": None,
                "created_at": created,
                "updated_at": created,
            }
        )
    return rows


def _contacts(draw: _Draw, org_rows: list[OrganizationRow]) -> list[ContactRow]:
    """2 to 5 per organization, plus 2 with no organization."""
    counts = [2] * 4 + [4] * 4 + [3] * 8
    draw.rng.shuffle(counts)
    pairs = [(f, l) for f in FIRST_NAMES for l in LAST_NAMES]
    names = draw.rng.sample(pairs, 50)
    statuses = ["lead"] * 20 + ["qualified"] * 13 + ["customer"] * 17
    draw.rng.shuffle(statuses)
    owners: list[int | None] = [org["id"] for org, n in zip(org_rows, counts) for _ in range(n)]
    owners += [None, None]
    rows: list[ContactRow] = []
    for i, (owner, (first, last), status) in enumerate(zip(owners, names, statuses), start=1):
        domain = _slug(org_rows[owner - 1]["name"]) + ".example" if owner else "mail.example"
        created = draw.at(draw.days_ago(draw.number(100, 400)))
        rows.append(
            {
                "id": i,
                "name": f"{first} {last}",
                "email": f"{first.lower()}.{last.lower()}@{domain}",
                "phone": f"+1 (415) 555-{draw.number(100, 199):04d}",
                "job_title": draw.pick(JOB_TITLES),
                "organization_id": owner,
                "status": status,
                "created_at": created,
                "updated_at": created,
            }
        )
    return rows


def _deal_specs(draw: _Draw) -> list[DealSpec]:
    """20 open (4 late), 18 won, 7 lost, in random order."""
    specs = [DealSpec(stage) for stage in stages.OPEN_KEYS for _ in range(5)]
    for i in LATE_POSITIONS:
        specs[i].late = True
    won_months = list(range(12)) + [draw.number(0, 11) for _ in range(6)]
    specs += [DealSpec("won", back=back) for back in won_months]
    lost_offsets = [draw.number(5, 80) for _ in range(3)] + [draw.number(100, 320) for _ in range(4)]
    for k, offset in enumerate(lost_offsets):
        reason = draw.pick(LOST_REASONS) if k % 7 not in (2, 5) else None
        specs.append(DealSpec("lost", ago=offset, reason=reason))
    draw.rng.shuffle(specs)
    return specs


def _deals(
    draw: _Draw, org_rows: list[OrganizationRow], contact_rows: list[ContactRow]
) -> tuple[list[DealRow], list[StageChangeRow]]:
    """The deals, and the stage changes that brought each one to its stage."""
    by_org: dict[int, list[ContactRow]] = {}
    for c in contact_rows:
        if c["organization_id"]:
            by_org.setdefault(c["organization_id"], []).append(c)
    specs = _deal_specs(draw)
    combos = [(p, k) for p in PRODUCTS for k in KINDS]
    deal_names = [f"{p} {k}" for p, k in draw.rng.sample(combos, len(specs))]
    change_rows: list[StageChangeRow] = []
    deal_rows = [
        _deal(draw, i, spec, name, org_rows, by_org, change_rows)
        for i, (spec, name) in enumerate(zip(specs, deal_names), start=1)
    ]
    _set_starting_positions(deal_rows)
    return deal_rows, change_rows


def _deal(
    draw: _Draw,
    deal_id: int,
    spec: DealSpec,
    name: str,
    org_rows: list[OrganizationRow],
    by_org: dict[int, list[ContactRow]],
    change_rows: list[StageChangeRow],
) -> DealRow:
    """One deal; appends its stage changes to `change_rows`."""
    org = draw.pick(org_rows)
    contact = draw.pick(by_org[org["id"]])
    value = (5000 + int(draw.rng.random() ** 2 * 195000)) // 500 * 500  # mostly modest, a few large
    close = _close_date(draw, spec)
    steps = list(pairwise(_path(draw, spec.stage)))
    step_dates = _step_dates(draw, spec.stage, close, len(steps))
    if steps:
        created = draw.at(step_dates[0] - timedelta(days=draw.number(1, 15)))
    else:
        created = draw.at(draw.days_ago(draw.number(30, 90)))
    for (frm, to), when in zip(steps, step_dates):
        change_rows.append(
            {
                "deal_id": deal_id,
                "from_stage": frm,
                "to_stage": to,
                "lost_reason": spec.reason if to == "lost" else None,
                "changed_at": draw.at(when),
                "id": len(change_rows) + 1,
            }
        )
    return {
        "id": deal_id,
        "name": name,
        "organization_id": org["id"],
        "contact_id": contact["id"],
        "stage": spec.stage,
        "value": value,
        "probability": stages.usual_probability(spec.stage),
        "close_date": close,
        "lost_reason": spec.reason if spec.stage == "lost" else None,
        "position": 0,
        "created_at": created,
        "updated_at": created,
    }


def _close_date(draw: _Draw, spec: DealSpec) -> date:
    if spec.stage == "won":
        # This month's wins close no later than today.
        last_day = draw.today.day if spec.back == 0 else 28
        return _month_start(draw.today, spec.back) + timedelta(days=draw.number(1, last_day) - 1)
    if spec.stage == "lost":
        return draw.days_ago(spec.ago)
    if spec.late:
        return draw.days_ago(draw.number(3, 30))
    return draw.today + timedelta(days=draw.number(5, 120))


def _path(draw: _Draw, stage: str) -> list[str]:
    """The stages a deal went through to reach `stage`."""
    open_keys = stages.OPEN_KEYS
    if stage == "won":
        return [*open_keys, "won"]
    if stage == "lost":
        return [*open_keys[: draw.number(0, 3) + 1], "lost"]
    return open_keys[: open_keys.index(stage) + 1]


def _step_dates(draw: _Draw, stage: str, close: date, count: int) -> list[date]:
    """The date of each of a deal's `count` stage changes, oldest first."""
    if not count:
        return []
    # Closed deals end on their close date; open ones moved recently, but never after a (late) close date.
    last = close if stage in ("won", "lost") else min(draw.days_ago(draw.number(1, 35)), close)
    dates = []
    for _ in range(count):
        dates.append(last)
        last = last - timedelta(days=draw.number(3, 25))
    dates.reverse()
    return dates


def _set_starting_positions(deal_rows: list[DealRow]) -> None:
    """R11.3: soonest close first in open stages, newest first in Won and Lost."""
    for key in stages.BY_KEY:
        column = [d for d in deal_rows if d["stage"] == key]
        if stages.is_open(key):
            column.sort(key=lambda d: (d["close_date"], d["id"]))
        else:
            column.sort(key=lambda d: (-d["close_date"].toordinal(), d["id"]))
        for position, d in enumerate(column):
            d["position"] = position


def _activities(draw: _Draw, contact_rows: list[ContactRow], deal_rows: list[DealRow]) -> list[ActivityRow]:
    """150 activities: overdue and upcoming follow-ups, then history, some of it with done follow-ups."""
    rows: list[ActivityRow] = []
    follow_texts = FOLLOW_UPS[:]
    draw.rng.shuffle(follow_texts)
    _add_follow_ups(draw, rows, contact_rows, deal_rows, follow_texts)
    history_start = len(rows)
    for _ in range(ACTIVITY_COUNT - history_start):
        _add_history(draw, rows, contact_rows, deal_rows)
    for i in draw.rng.sample(range(history_start, len(rows)), DONE):
        row = rows[i]
        row["follow_up_date"] = min(row["occurred_at"].date() + timedelta(days=draw.number(2, 10)), draw.today)
        row["follow_up_done"] = True
    return rows


def _add_activity(
    rows: list[ActivityRow],
    kind: str,
    description: str,
    occurred: datetime,
    contact: ContactRow | None,
    deal: DealRow | None,
    follow: date | None = None,
) -> None:
    rows.append(
        {
            "type": kind,
            "description": description,
            "occurred_at": occurred,
            "contact_id": contact["id"] if contact else None,
            "deal_id": deal["id"] if deal else None,
            "follow_up_date": follow,
            "follow_up_done": False,
            "created_at": occurred,
            "updated_at": occurred,
            "id": len(rows) + 1,
        }
    )


def _add_follow_ups(
    draw: _Draw,
    rows: list[ActivityRow],
    contact_rows: list[ContactRow],
    deal_rows: list[DealRow],
    follow_texts: list[str],
) -> None:
    """Open follow-ups on deals old enough to have them: OVERDUE overdue, then UPCOMING upcoming."""
    old_enough = [
        d for d in deal_rows if stages.is_open(d["stage"]) and d["created_at"].date() <= draw.days_ago(26)
    ] or deal_rows
    for n, overdue in enumerate([True] * OVERDUE + [False] * UPCOMING):
        deal = draw.pick(old_enough)
        contact = contact_rows[deal["contact_id"] - 1]
        kind = draw.pick(["note", "call", "email"])
        if overdue:
            occurred_day = draw.days_ago(draw.number(10, 25))
            follow = occurred_day + timedelta(days=draw.number(3, 9))
        else:
            occurred_day = draw.days_ago(draw.number(1, 8))
            follow = draw.today + timedelta(days=draw.number(1, 14))
        _add_activity(rows, kind, follow_texts[n % len(follow_texts)], draw.at(occurred_day), contact, deal, follow)


def _add_history(
    draw: _Draw, rows: list[ActivityRow], contact_rows: list[ContactRow], deal_rows: list[DealRow]
) -> None:
    """One past activity: on a deal with its contact, on a deal alone, or with a contact alone."""
    kind = draw.pick(["note", "call", "note", "call", "email", "email"])
    roll = draw.rng.random()
    deal: DealRow | None
    contact: ContactRow | None
    if roll < 0.70 or roll >= 0.85:
        deal = draw.pick(deal_rows)
        contact = contact_rows[deal["contact_id"] - 1] if roll < 0.70 else None
        occurred_day = _day_in_life_of(draw, deal)
    else:
        deal, contact = None, draw.pick(contact_rows)
        occurred_day = draw.days_ago(draw.number(0, 364))
    description = _describe(draw, kind, deal, contact)
    _add_activity(rows, kind, description, draw.at(occurred_day), contact, deal)


def _day_in_life_of(draw: _Draw, deal: DealRow) -> date:
    """A day in the last year between the deal's creation and its close (or today, if it's open)."""
    low = max(deal["created_at"].date(), draw.days_ago(364))
    high = min(deal["close_date"], draw.today) if not stages.is_open(deal["stage"]) else draw.today
    low = min(low, high)
    return low + timedelta(days=int(draw.rng.random() * ((high - low).days + 1)))


def _describe(draw: _Draw, kind: str, deal: DealRow | None, contact: ContactRow | None) -> str:
    pool = {"note": NOTES, "call": CALLS, "email": EMAILS}[kind]
    template = draw.pick(pool)
    return template.format(
        first=contact["name"].split()[0] if contact else "the team",
        deal=deal["name"].lower() if deal else "the account",
    )


def _created_before_what_needs_them(
    org_rows: list[OrganizationRow],
    contact_rows: list[ContactRow],
    deal_rows: list[DealRow],
    activity_rows: list[ActivityRow],
) -> None:
    """Make every record exist before anything that refers to it.

    Creation times are drawn separately, so a deal could predate its organization, or an activity
    its contact. Parents are moved earlier, not children later: the children's dates carry the
    stage history and the dashboard figures. No random numbers are drawn here.
    """
    margin = timedelta(hours=1)
    orgs = {r["id"]: r for r in org_rows}
    people = {r["id"]: r for r in contact_rows}
    deal_by_id = {r["id"]: r for r in deal_rows}

    def before(row: OrganizationRow | ContactRow | DealRow, when: datetime) -> None:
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
    conn.execute(insert(organizations), data["organizations"])
    conn.execute(insert(contacts), data["contacts"])
    conn.execute(insert(deals), data["deals"])
    conn.execute(insert(stage_changes), data["stage_changes"])
    conn.execute(insert(activities), data["activities"])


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
