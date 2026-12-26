def timeline(client, kind, record):
    r = client.get(f"/api/{kind}/{record['id']}/timeline")
    assert r.status_code == 200
    return r.json()


def test_newest_first_with_activities_and_stage_changes_mixed(client, make):
    org = make.org()
    ann = make.contact(org)
    deal = make.deal(org, ann)
    make.activity(deal_id=deal["id"], description="old", occurred_at="2026-12-01T09:00:00")
    make.activity(deal_id=deal["id"], description="newer", occurred_at="2026-12-20T09:00:00")
    client.post(f"/api/deals/{deal['id']}/move", json={"stage": "qualified", "index": 0})  # now: 2026-12-26 14:30
    entries = timeline(client, "deals", deal)
    assert [e.get("description") or e["text"] for e in entries] == ["Moved from New to Qualified", "newer", "old"]
    assert [e["kind"] for e in entries] == ["stage_change", "activity", "activity"]


def test_linked_names_are_included(client, make):
    org = make.org(name="Acme")
    ann = make.contact(org, name="Ann")
    deal = make.deal(org, ann, name="Renewal")
    make.activity(contact_id=ann["id"], deal_id=deal["id"])
    entry = timeline(client, "contacts", ann)[0]
    assert entry["contact"]["name"] == "Ann" and entry["deal"]["name"] == "Renewal"
    assert entry["organization"] == {"id": org["id"], "name": "Acme"}


def test_the_same_activity_is_on_every_linked_timeline_once(client, make):
    org = make.org()
    ann = make.contact(org)
    deal = make.deal(org, ann)
    act = make.activity(contact_id=ann["id"], deal_id=deal["id"])
    for kind, record in [("contacts", ann), ("deals", deal), ("organizations", org)]:
        ids = [e["id"] for e in timeline(client, kind, record) if e["kind"] == "activity"]
        assert ids == [act["id"]], kind


def test_an_organization_timeline_gathers_contact_only_and_deal_only_activities(client, make):
    org = make.org()
    ann = make.contact(org)
    deal = make.deal(org, ann)
    a = make.activity(contact_id=ann["id"])
    b = make.activity(deal_id=deal["id"])
    elsewhere = make.activity(contact_id=make.contact()["id"])
    ids = {e["id"] for e in timeline(client, "organizations", org) if e["kind"] == "activity"}
    assert ids == {a["id"], b["id"]} and elsewhere["id"] not in ids


def test_stage_changes_are_on_the_deal_and_organization_timelines_not_the_contact(client, make):
    org = make.org()
    ann = make.contact(org)
    deal = make.deal(org, ann)
    client.post(f"/api/deals/{deal['id']}/move", json={"stage": "lost", "index": 0, "lost_reason": "Budget"})
    for kind, record in [("deals", deal), ("organizations", org)]:
        [entry] = timeline(client, kind, record)
        assert entry["text"] == "Moved from New to Lost" and entry["lost_reason"] == "Budget"
    assert timeline(client, "contacts", ann) == []


def test_entries_with_the_same_time_come_newest_record_first(client, make):
    contact = make.contact()
    first = make.activity(contact_id=contact["id"], description="first")
    second = make.activity(contact_id=contact["id"], description="second")
    assert [e["id"] for e in timeline(client, "contacts", contact)] == [second["id"], first["id"]]


def test_overdue_follow_ups_are_marked(client, make):
    contact = make.contact()
    make.activity(contact_id=contact["id"], follow_up_date="2026-12-25", description="late")
    make.activity(contact_id=contact["id"], follow_up_date="2026-12-26", description="today")
    entries = {e["description"]: e for e in timeline(client, "contacts", contact)}
    assert entries["late"]["overdue"] is True and entries["today"]["overdue"] is False


def test_timeline_of_a_missing_record_is_404(client):
    for kind in ("organizations", "contacts", "deals"):
        assert client.get(f"/api/{kind}/999/timeline").status_code == 404
