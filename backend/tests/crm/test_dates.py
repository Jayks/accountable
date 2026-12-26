from datetime import datetime

from backend.app.core import clock


def test_the_clock_starts_at_the_given_moment_and_runs_on(monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_NOW", "2027-01-31T23:59:58")
    clock.set_start(None)
    first = clock.now()
    assert first.date().isoformat() == "2027-01-31" and first.hour == 23
    assert clock.now() >= first


def test_the_clock_without_a_start_is_the_local_date(monkeypatch):
    monkeypatch.delenv("ACCOUNTABLE_NOW", raising=False)
    clock.set_start(None)
    assert abs((clock.now() - datetime.now()).total_seconds()) < 2
    assert clock.today() == datetime.now().date()


def test_late_is_false_on_the_close_date_and_true_the_day_after(client, make):
    on_day = make.deal(close_date="2026-12-26")
    after = make.deal(close_date="2026-12-25")
    assert client.get(f"/api/deals/{on_day['id']}").json()["late"] is False
    assert client.get(f"/api/deals/{after['id']}").json()["late"] is True


def test_closed_deals_are_never_late(client, make):
    won = make.deal(stage="won", close_date="2026-01-01")
    lost = make.deal(stage="lost", close_date="2026-01-01")
    assert client.get(f"/api/deals/{won['id']}").json()["late"] is False
    assert client.get(f"/api/deals/{lost['id']}").json()["late"] is False


def test_created_and_updated_times_follow_the_clock(client):
    org = client.post("/api/organizations", json={"name": "A"}).json()
    assert org["created_at"] == "2026-12-26T14:30:00"
    clock.set_start(datetime(2026, 12, 27, 9, 0), freeze=True)
    updated = client.put(f"/api/organizations/{org['id']}", json={"name": "B"}).json()
    assert updated["updated_at"] == "2026-12-27T09:00:00" and updated["created_at"] == "2026-12-26T14:30:00"
