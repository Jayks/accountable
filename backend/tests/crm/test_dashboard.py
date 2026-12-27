from datetime import datetime

from backend.app.core import clock


def dashboard(client):
    r = client.get("/api/dashboard")
    assert r.status_code == 200
    return r.json()


def known_data(make):
    org = make.org()
    ann = make.contact(org)
    kw = {"org": org, "contact": ann}
    make.deal(stage="new", value=10000, close_date="2027-02-01", **kw)  # expected 1,000
    make.deal(stage="proposal", value=20000, close_date="2027-01-20", **kw)  # 10,000
    make.deal(stage="negotiation", value=40000, close_date="2026-12-01", **kw)  # 30,000, late
    make.deal(stage="won", value=30000, close_date="2026-12-05", **kw)
    make.deal(stage="won", value=20000, close_date="2026-11-10", **kw)
    make.deal(stage="won", value=25000, close_date="2026-11-20", **kw)
    make.deal(stage="won", value=99999, close_date="2025-12-20", **kw)  # outside the 12 months
    make.deal(stage="lost", value=5000, close_date="2026-12-03", **kw)
    make.deal(stage="lost", value=7000, close_date="2026-03-03", **kw)
    return org, ann


def test_open_count_value_expected_and_late(client, make):
    known_data(make)
    d = dashboard(client)
    assert d["open"]["count"] == 3 and d["open"]["value"] == 70000 and d["open"]["expected"] == 41000
    assert d["open"]["late_count"] == 1
    assert {s["stage"]: s["value"] for s in d["open"]["by_stage"]} == {
        "new": 10000,
        "qualified": 0,
        "proposal": 20000,
        "negotiation": 40000,
    }


def test_won_this_month_and_last_month(client, make):
    known_data(make)
    w = dashboard(client)["won_this_month"]
    assert (w["count"], w["value"], w["last_month_value"]) == (1, 30000, 45000)


def test_win_rate_over_twelve_months(client, make):
    known_data(make)
    d = dashboard(client)
    assert (d["won_12"], d["lost_12"]) == (3, 2) and d["win_rate"] == 0.6


def test_win_rate_covers_a_rolling_year_early_in_a_month(client, make):
    """On Jan 10 the charts start at February, but the win rate still covers deals closed since Jan 10 last year."""
    clock.set_start(datetime(2027, 1, 10, 9, 0), freeze=True)
    make.deal(stage="won", close_date="2026-01-20")  # in the last 12 months, before the charts' first month
    make.deal(stage="lost", close_date="2026-01-11")
    make.deal(stage="won", close_date="2026-01-10")  # exactly a year ago: outside
    d = dashboard(client)
    assert (d["won_12"], d["lost_12"]) == (1, 1) and d["win_rate"] == 0.5
    assert sum(m["won_count"] + m["lost_count"] for m in d["months"]) == 0


def test_no_win_rate_when_nothing_closed(client, make):
    make.deal(stage="new")
    d = dashboard(client)
    assert d["win_rate"] is None and d["won_this_month"]["value"] == 0


def test_twelve_months_ending_now_zero_filled_for_december(client, make):
    known_data(make)
    months = dashboard(client)["months"]
    assert [m["month"] for m in months] == [f"2026-{i:02d}" for i in range(1, 13)]
    by = {m["month"]: m for m in months}
    assert by["2026-11"]["won_count"] == 2 and by["2026-11"]["won_value"] == 45000
    assert by["2026-12"]["lost_count"] == 1 and by["2026-03"]["lost_count"] == 1
    assert by["2026-07"] == {"month": "2026-07", "won_count": 0, "won_value": 0, "lost_count": 0}


def test_twelve_months_ending_now_for_january(client, make):
    known_data(make)
    clock.set_start(datetime(2027, 1, 15, 9, 0), freeze=True)
    months = dashboard(client)["months"]
    assert months[0]["month"] == "2026-02" and months[-1]["month"] == "2027-01"
    assert len(months) == 12
    assert sum(m["won_count"] for m in months) == 3  # December 2025 is out, the rest are in
    assert dashboard(client)["won_this_month"]["value"] == 0
    assert dashboard(client)["won_this_month"]["last_month_value"] == 30000


def test_funnel_counts_per_concern_7_and_leaves_lost_out(client, make):
    known_data(make)
    f = {x["stage"]: x for x in dashboard(client)["funnel"]}
    won_value = 30000 + 20000 + 25000 + 99999
    assert (f["new"]["count"], f["new"]["value"]) == (3 + 4, 70000 + won_value)  # everything open, plus Won
    assert (f["qualified"]["count"], f["qualified"]["value"]) == (2 + 4, 60000 + won_value)
    assert (f["proposal"]["count"], f["proposal"]["value"]) == (2 + 4, 60000 + won_value)
    assert (f["negotiation"]["count"], f["negotiation"]["value"]) == (1 + 4, 40000 + won_value)
    assert (f["won"]["count"], f["won"]["value"]) == (4, won_value)
    assert list(f) == ["new", "qualified", "proposal", "negotiation", "won"]


def test_follow_ups_overdue_or_due_within_14_days_overdue_first(client, make):
    ann = make.contact()
    mk = lambda text, date, **kw: make.activity(contact_id=ann["id"], description=text, follow_up_date=date, **kw)
    mk("in 14 days", "2027-01-09")
    mk("today", "2026-12-26")
    mk("overdue", "2026-12-20")
    mk("in 15 days", "2027-01-10")
    done = mk("done", "2026-12-21")
    client.patch(f"/api/activities/{done['id']}/follow-up", json={"done": True})
    make.activity(contact_id=ann["id"], description="no follow-up")
    ups = dashboard(client)["follow_ups"]
    assert [u["description"] for u in ups] == ["overdue", "today", "in 14 days"]
    assert [u["overdue"] for u in ups] == [True, False, False]
    assert ups[0]["contact"]["name"] == ann["name"]


def test_recent_activity_newest_first_including_stage_changes(client, make):
    org = make.org()
    ann = make.contact(org)
    deal = make.deal(org, ann)
    for day in range(1, 7):
        make.activity(contact_id=ann["id"], description=f"day {day}", occurred_at=f"2026-12-{day:02d}T10:00:00")
    client.post(f"/api/deals/{deal['id']}/move", json={"stage": "lost", "index": 0, "lost_reason": "Budget"})
    recent = dashboard(client)["recent"]
    assert len(recent) == 5
    assert recent[0]["kind"] == "stage_change" and recent[0]["text"] == "Moved from New to Lost"
    assert [r["description"] for r in recent[1:]] == ["day 6", "day 5", "day 4", "day 3"]


def test_the_figures_reflect_a_change(client, make):
    known_data(make)
    before = dashboard(client)["won_this_month"]["value"]
    deal = next(d for d in client.get("/api/deals").json() if d["stage"] == "proposal")
    client.post(f"/api/deals/{deal['id']}/move", json={"stage": "won", "index": 0})
    assert dashboard(client)["won_this_month"]["value"] == before + 20000


def test_a_closed_deal_dated_after_today_counts_this_month(client, make):
    make.deal(stage="won", value=30000, close_date="2027-01-15")
    make.deal(stage="lost", value=5000, close_date="2027-03-01")
    d = dashboard(client)
    assert (d["won_this_month"]["count"], d["won_this_month"]["value"]) == (1, 30000)
    assert (d["won_12"], d["lost_12"]) == (1, 1)
    assert d["months"][-1]["lost_count"] == 1
