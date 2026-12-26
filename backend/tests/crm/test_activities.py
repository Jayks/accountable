def test_create_get_update_delete(client, make):
    contact = make.contact(name="Ann")
    deal = make.deal(contact=contact, name="Renewal")
    r = client.post(
        "/api/activities",
        json={"type": "call", "description": "Called Ann", "occurred_at": "2026-12-20T10:15", "contact_id": contact["id"], "deal_id": deal["id"], "follow_up_date": "2026-12-30"},
    )
    assert r.status_code == 201
    activity = r.json()
    assert (activity["contact_name"], activity["deal_name"], activity["follow_up_done"]) == ("Ann", "Renewal", False)
    assert activity["occurred_at"] == "2026-12-20T10:15:00"

    updated = client.put(
        f"/api/activities/{activity['id']}",
        json={"type": "email", "description": "Emailed Ann", "occurred_at": "2026-12-21T09:00", "contact_id": contact["id"]},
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
