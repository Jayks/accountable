from datetime import UTC, datetime


def test_create_get_update_delete(client, make):
    contact = make.contact(name="Ann")
    deal = make.deal(contact=contact, name="Renewal")
    r = client.post(
        "/api/activities",
        json={
            "type": "call",
            "description": "Called Ann",
            "occurred_at": "2026-12-20T10:15",
            "contact_id": contact["id"],
            "deal_id": deal["id"],
            "follow_up_date": "2026-12-30",
        },
    )
    assert r.status_code == 201
    activity = r.json()
    assert (activity["contact_name"], activity["deal_name"], activity["follow_up_done"]) == ("Ann", "Renewal", False)
    assert activity["occurred_at"] == "2026-12-20T10:15:00"

    updated = client.put(
        f"/api/activities/{activity['id']}",
        json={
            "type": "email",
            "description": "Emailed Ann",
            "occurred_at": "2026-12-21T09:00",
            "contact_id": contact["id"],
        },
    ).json()
    assert (updated["type"], updated["deal_name"], updated["follow_up_date"]) == ("email", None, None)

    assert client.delete(f"/api/activities/{activity['id']}").status_code == 204
    assert client.get(f"/api/activities/{activity['id']}").status_code == 404


def test_editing_the_follow_up_date_reopens_it(client, make):
    contact = make.contact()
    activity = make.activity(contact_id=contact["id"], follow_up_date="2026-12-30")
    client.patch(f"/api/activities/{activity['id']}/follow-up", json={"done": True})
    body = {"type": "note", "description": "Same", "occurred_at": "2026-12-20T10:00", "contact_id": contact["id"]}
    same_date = client.put(f"/api/activities/{activity['id']}", json={**body, "follow_up_date": "2026-12-30"}).json()
    assert same_date["follow_up_done"] is True
    new_date = client.put(f"/api/activities/{activity['id']}", json={**body, "follow_up_date": "2027-01-05"}).json()
    assert new_date["follow_up_done"] is False


def test_follow_up_cannot_be_marked_on_an_activity_without_one(client, make):
    contact = make.contact()
    activity = make.activity(contact_id=contact["id"])
    response = client.patch(f"/api/activities/{activity['id']}/follow-up", json={"done": True})
    assert response.status_code == 422
    assert client.get(f"/api/activities/{activity['id']}").json()["follow_up_done"] is False


def test_a_missing_activity_is_named_properly(client):
    assert client.get("/api/activities/999").json() == {"detail": "Activity not found"}


def test_a_bad_contact_id_reports_only_itself(client):
    body = {"type": "note", "description": "x", "occurred_at": "2026-12-20T10:00:00", "contact_id": "abc"}
    response = client.post("/api/activities", json=body)
    assert response.status_code == 422
    assert [e["loc"] for e in response.json()["detail"]] == [["body", "contact_id"]]


def test_an_occurred_at_with_a_zone_is_converted_to_local_time(client, make):
    contact = make.contact()
    activity = make.activity(contact_id=contact["id"], occurred_at="2026-12-20T10:00:00Z")
    expected = datetime(2026, 12, 20, 10, tzinfo=UTC).astimezone().replace(tzinfo=None)
    assert activity["occurred_at"] == expected.isoformat()


def test_a_time_that_overflows_in_local_time_is_a_field_error(client, make):
    contact = make.contact()
    statuses = []
    # Whatever the local zone, at least one of these lands outside years 1 to 9999 once converted.
    for when in ("0001-01-01T00:00:00+14:00", "9999-12-31T23:59:00-14:00"):
        r = client.post(
            "/api/activities",
            json={"type": "note", "description": "x", "occurred_at": when, "contact_id": contact["id"]},
        )
        statuses.append(r.status_code)
        if r.status_code == 422:
            assert [d["loc"][-1] for d in r.json()["detail"]] == ["occurred_at"]
    assert 422 in statuses and set(statuses) <= {201, 422}
