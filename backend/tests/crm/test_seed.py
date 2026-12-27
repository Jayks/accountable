import threading
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta

import pytest
from sqlalchemy import func, select

from backend.app.core.db import make_engine
from backend.app.crm import seed, stages
from backend.app.crm.tables import organizations

TODAYS = [datetime(2026, 12, 26, 14, 30), datetime(2027, 1, 1, 9, 0)]


@pytest.fixture(params=TODAYS, ids=lambda d: d.date().isoformat())
def now(request):
    return request.param


@pytest.fixture
def data(now):
    return seed.build(now.date(), now)


def months_back(today: date, d: date) -> int:
    return (today.year * 12 + today.month) - (d.year * 12 + d.month)


def test_counts_are_in_the_ranges(data):
    assert len(data["organizations"]) == 16
    assert len(data["contacts"]) == 50
    assert len(data["deals"]) == 45
    assert len(data["activities"]) == 150
    assert all(5000 <= d["value"] <= 200000 for d in data["deals"])


def test_organizations_span_industries_with_no_real_companies(data):
    assert len({o["industry"] for o in data["organizations"]}) >= 8


def test_contacts_per_organization_statuses_and_gaps(data):
    per_org = Counter(c["organization_id"] for c in data["contacts"] if c["organization_id"])
    assert all(2 <= n <= 5 for n in per_org.values()) and len(per_org) == 16
    assert sum(1 for c in data["contacts"] if c["organization_id"] is None) == 2
    statuses = Counter(c["status"] for c in data["contacts"])
    assert set(statuses) == {"lead", "qualified", "customer"}
    assert 18 <= statuses["lead"] <= 22 and 11 <= statuses["qualified"] <= 14 and 16 <= statuses["customer"] <= 19
    assert all(c["email"] for c in data["contacts"])


def test_every_stage_present_and_open_deals_close_in_the_next_four_months(data, now):
    by_stage = Counter(d["stage"] for d in data["deals"])
    assert set(by_stage) == set(stages.BY_KEY)
    assert (by_stage["won"], by_stage["lost"]) == (18, 7)
    open_deals = [d for d in data["deals"] if stages.is_open(d["stage"])]
    assert len(open_deals) == 20 and all(by_stage[k] == 5 for k in stages.OPEN_KEYS)
    late = [d for d in open_deals if d["close_date"] < now.date()]
    assert 4 <= len(late) <= 5
    assert all(d["close_date"] <= now.date() + timedelta(days=120) for d in open_deals)


def test_a_win_in_each_of_the_last_12_months_and_none_in_the_future(data, now):
    won = [d for d in data["deals"] if d["stage"] == "won"]
    assert {months_back(now.date(), d["close_date"]) for d in won} == set(range(12))
    closed = [d for d in data["deals"] if not stages.is_open(d["stage"])]
    assert all(d["close_date"] <= now.date() for d in closed)
    assert all(months_back(now.date(), d["close_date"]) <= 11 for d in closed)


def test_lost_reasons_on_most_lost_deals_and_a_few_lost_recently(data, now):
    lost = [d for d in data["deals"] if d["stage"] == "lost"]
    assert sum(1 for d in lost if d["lost_reason"]) >= 5
    assert sum(1 for d in lost if d["close_date"] >= now.date() - timedelta(days=90)) >= 2


def test_activities_and_follow_ups(data, now):
    today = now.date()
    acts = data["activities"]
    assert all(a["occurred_at"] <= now and a["occurred_at"].date() >= today - timedelta(days=365) for a in acts)
    assert all(a["contact_id"] or a["deal_id"] for a in acts)
    both = sum(1 for a in acts if a["contact_id"] and a["deal_id"])
    assert both > len(acts) / 2
    open_follow = [a for a in acts if a["follow_up_date"] and not a["follow_up_done"]]
    overdue = [a for a in open_follow if a["follow_up_date"] < today]
    upcoming = [a for a in open_follow if today <= a["follow_up_date"] <= today + timedelta(days=14)]
    assert (len(overdue), len(upcoming)) == (4, 8) and len(open_follow) == 12
    assert any(a["follow_up_done"] for a in acts)
    assert all(a["follow_up_date"] >= a["occurred_at"].date() for a in acts if a["follow_up_date"])


def test_stage_changes_are_in_order_and_not_after_the_close_date(data):
    deals = {d["id"]: d for d in data["deals"]}
    changes: dict[int, list] = {}
    for c in data["stage_changes"]:
        changes.setdefault(c["deal_id"], []).append(c)
    for deal_id, deal in deals.items():
        chain = changes.get(deal_id, [])
        if deal["stage"] == "new":
            assert chain == []
            continue
        assert chain, deal
        assert chain[0]["from_stage"] == "new" and chain[-1]["to_stage"] == deal["stage"]
        assert [a["to_stage"] for a in chain[:-1]] == [b["from_stage"] for b in chain[1:]]
        times = [c["changed_at"] for c in chain]
        assert times == sorted(times) and len(set(times)) == len(times)
        assert deal["created_at"] <= times[0]
        assert times[-1].date() <= deal["close_date"], deal  # open late deals too (R11.2)
        if deal["stage"] == "lost":
            assert chain[-1]["lost_reason"] == deal["lost_reason"]


def test_card_order_starts_by_close_date(data):
    for key in stages.BY_KEY:
        column = sorted((d for d in data["deals"] if d["stage"] == key), key=lambda d: d["position"])
        assert [d["position"] for d in column] == list(range(len(column)))
        dates = [d["close_date"] for d in column]
        assert dates == sorted(dates, reverse=not stages.is_open(key))


STRIP = {"created_at", "updated_at", "occurred_at", "changed_at", "close_date", "follow_up_date", "position"}


def test_same_data_apart_from_dates_for_two_different_todays():
    a, b = (seed.build(n.date(), n) for n in TODAYS)
    for (table, rows_a), rows_b in zip(a.items(), b.values(), strict=True):
        strip = lambda rows: [{k: v for k, v in r.items() if k not in STRIP} for r in rows]
        assert strip(rows_a) == strip(rows_b), table


def test_the_data_is_the_same_on_every_run(now):
    assert seed.build(now.date(), now) == seed.build(now.date(), now)


def test_load_and_reseed_replace_every_row(db_file, now):
    from backend.app.core import clock

    clock.set_start(now, freeze=True)
    engine = make_engine(db_file)
    seed.reset(engine)
    with engine.begin() as conn:
        conn.execute(organizations.insert().values(name="Extra", created_at=now, updated_at=now))
        assert conn.execute(select(func.count()).select_from(organizations)).scalar_one() == 17
    seed.reset(engine)
    with engine.begin() as conn:
        rows = conn.execute(select(organizations.c.id, organizations.c.name)).all()
    assert len(rows) == 16 and "Extra" not in {r.name for r in rows} and [r.id for r in rows] == list(range(1, 17))


def test_a_reset_seen_from_a_second_connection_never_shows_missing_tables(db_file, now):
    from backend.app.core import clock

    clock.set_start(now, freeze=True)
    writer, reader = make_engine(db_file), make_engine(db_file)
    seed.reset(writer)
    seen = []
    stop = threading.Event()

    def read():
        while not stop.is_set():
            with reader.begin() as conn:
                seen.append(conn.execute(select(func.count()).select_from(organizations)).scalar_one())

    # The reader's first error, such as a missing table, stops it and is raised here by result().
    with ThreadPoolExecutor(max_workers=1) as pool:
        reading = pool.submit(read)
        try:
            for _ in range(5):
                seed.reset(writer)
        finally:
            stop.set()
        reading.result()
    assert seen and set(seen) == {16}


@pytest.mark.parametrize("start", [date(2026, 1, 1), date(2027, 1, 1)], ids=["2026", "2027"])
def test_no_stage_change_comes_after_a_close_date_on_any_day(start):
    for offset in range(0, 365, 3):
        today = start + timedelta(days=offset)
        built = seed.build(today, datetime.combine(today, datetime.min.time()).replace(hour=12))
        close = {d["id"]: d["close_date"] for d in built["deals"]}
        late = [c for c in built["stage_changes"] if c["changed_at"].date() > close[c["deal_id"]]]
        assert late == [], today


def ordering_problems(built: seed.SeedData) -> list[str]:
    """Anything that refers to a record from before that record existed."""
    orgs = {r["id"]: r["created_at"] for r in built["organizations"]}
    people = {r["id"]: r["created_at"] for r in built["contacts"]}
    deal_at = {r["id"]: r["created_at"] for r in built["deals"]}
    problems = [
        f"contact {c['id']}"
        for c in built["contacts"]
        if c["organization_id"] and c["created_at"] < orgs[c["organization_id"]]
    ]
    for d in built["deals"]:
        if d["organization_id"] and d["created_at"] < orgs[d["organization_id"]]:
            problems.append(f"deal {d['id']} before its organization")
        if d["contact_id"] and d["created_at"] < people[d["contact_id"]]:
            problems.append(f"deal {d['id']} before its contact")
    for c in built["stage_changes"]:
        if c["changed_at"] < deal_at[c["deal_id"]]:
            problems.append(f"stage change {c['id']} before its deal")
    for a in built["activities"]:
        if a["contact_id"] and a["occurred_at"] < people[a["contact_id"]]:
            problems.append(f"activity {a['id']} before its contact")
        if a["deal_id"] and a["occurred_at"] < deal_at[a["deal_id"]]:
            problems.append(f"activity {a['id']} before its deal")
    return problems


@pytest.mark.parametrize("start", [date(2026, 1, 1), date(2027, 1, 1)], ids=["2026", "2027"])
def test_nothing_refers_to_a_record_from_before_it_existed(start):
    for offset in range(0, 365, 15):
        today = start + timedelta(days=offset)
        built = seed.build(today, datetime.combine(today, datetime.min.time()).replace(hour=12))
        assert ordering_problems(built) == [], today
