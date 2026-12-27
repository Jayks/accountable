"""Concern 4: only the full save enforces links; quick changes work while a gap is open."""


def deal_with_gaps(client, make):
    org = make.org()
    contact = make.contact(org)
    deal = make.deal(org, contact)
    client.delete(f"/api/organizations/{org['id']}")
    client.delete(f"/api/contacts/{contact['id']}")
    return client.get(f"/api/deals/{deal['id']}").json()


def test_a_deal_with_gaps_can_be_read(client, make):
    deal = deal_with_gaps(client, make)
    assert deal["organization_id"] is None and deal["contact_id"] is None
    assert deal["organization_name"] is None and deal["contact_name"] is None


def test_a_deal_with_gaps_can_be_moved(client, make):
    deal = deal_with_gaps(client, make)
    moved = client.post(f"/api/deals/{deal['id']}/move", json={"stage": "qualified", "index": 0})
    assert moved.status_code == 200 and moved.json()["stage"] == "qualified"


def test_a_full_save_without_the_links_is_rejected(client, make):
    deal = deal_with_gaps(client, make)
    body = {"name": deal["name"], "stage": "new", "value": 100, "close_date": "2027-01-01"}
    r = client.put(f"/api/deals/{deal['id']}", json=body)
    assert r.status_code == 422
    assert {e["loc"][-1] for e in r.json()["detail"]} == {"organization_id", "contact_id"}


def test_a_full_save_with_the_gap_filled_works(client, make):
    deal = deal_with_gaps(client, make)
    org = make.org()
    body = {
        "name": deal["name"],
        "stage": "new",
        "value": 100,
        "close_date": "2027-01-01",
        "organization_id": org["id"],
        "contact_id": make.contact(org)["id"],
    }
    assert client.put(f"/api/deals/{deal['id']}", json=body).status_code == 200


def test_a_contact_with_no_organization_can_be_read_and_have_activities(client, make):
    org = make.org()
    contact = make.contact(org)
    client.delete(f"/api/organizations/{org['id']}")
    assert client.get(f"/api/contacts/{contact['id']}").json()["organization_name"] is None
    activity = make.activity(contact_id=contact["id"], follow_up_date="2026-12-30")
    done = client.patch(f"/api/activities/{activity['id']}/follow-up", json={"done": True})
    assert done.status_code == 200 and done.json()["follow_up_done"] is True


def test_a_contact_full_save_without_organization_is_rejected(client, make):
    org = make.org()
    contact = make.contact(org)
    client.delete(f"/api/organizations/{org['id']}")
    r = client.put(f"/api/contacts/{contact['id']}", json={"name": "Same", "email": "same@x.com"})
    assert r.status_code == 422 and r.json()["detail"][0]["loc"][-1] == "organization_id"
