def test_marking_done_and_undone(client, make):
    contact = make.contact()
    activity = make.activity(contact_id=contact["id"], follow_up_date="2026-12-30")
    assert activity["follow_up_done"] is False
    done = client.patch(f"/api/activities/{activity['id']}/follow-up", json={"done": True}).json()
    assert done["follow_up_done"] is True
    undone = client.patch(f"/api/activities/{activity['id']}/follow-up", json={"done": False}).json()
    assert undone["follow_up_done"] is False


def test_it_is_saved(client, make):
    activity = make.activity(contact_id=make.contact()["id"], follow_up_date="2026-12-30")
    client.patch(f"/api/activities/{activity['id']}/follow-up", json={"done": True})
    assert client.get(f"/api/activities/{activity['id']}").json()["follow_up_done"] is True


def test_unknown_activity_and_bad_body(client, make):
    assert client.patch("/api/activities/999/follow-up", json={"done": True}).status_code == 404
    activity = make.activity(contact_id=make.contact()["id"])
    assert client.patch(f"/api/activities/{activity['id']}/follow-up", json={}).status_code == 422
