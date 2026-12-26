"""Figures that appear in more than one place must agree, and endpoints must refuse states the UI never makes."""

import pytest

# (value, probability): includes exact halves, which are where half-up and round-down differ.
CASES = [(1001, 50), (999, 25), (1, 50), (1005, 10), (100, 33), (0, 75), (333, 100), (7, 0)]


def half_up(value: int, probability: int) -> int:
    return (value * probability + 50) // 100


@pytest.mark.parametrize("value,probability", CASES)
def test_a_deals_expected_revenue_rounds_half_up(client, make, value, probability):
    deal = make.deal(value=value, probability=probability)
    assert deal["expected_revenue"] == half_up(value, probability)


def test_organization_dashboard_and_deals_agree_on_expected_revenue(client, make):
    org = make.org()
    for value, probability in CASES:
        make.deal(org=org, value=value, probability=probability)
    deals = client.get("/api/deals").json()
    from_deals = sum(d["expected_revenue"] for d in deals)
    assert from_deals == sum(half_up(v, p) for v, p in CASES)
    assert client.get(f"/api/organizations/{org['id']}").json()["open_expected"] == from_deals
    assert client.get("/api/dashboard").json()["open"]["expected"] == from_deals


def test_organization_open_expected_leaves_out_won_and_lost_deals(client, make):
    org = make.org()
    make.deal(org=org, value=1000, probability=50)
    make.deal(org=org, value=5000, stage="won", probability=100)
    make.deal(org=org, value=5000, stage="lost", probability=0)
    assert client.get(f"/api/organizations/{org['id']}").json()["open_expected"] == 500


def test_open_expected_is_zero_for_an_organization_with_no_deals(client, make):
    org = make.org()
    assert client.get(f"/api/organizations/{org['id']}").json()["open_expected"] == 0


def test_follow_up_endpoint_404s_for_a_missing_activity(client):
    assert client.patch("/api/activities/9999/follow-up", json={"done": True}).status_code == 404


def test_follow_up_can_be_ticked_and_unticked(client, make):
    contact = make.contact()
    activity = make.activity(contact_id=contact["id"], follow_up_date="2027-01-05")
    url = f"/api/activities/{activity['id']}/follow-up"
    assert client.patch(url, json={"done": True}).json()["follow_up_done"] is True
    assert client.patch(url, json={"done": False}).json()["follow_up_done"] is False


def test_follow_up_rejected_after_the_date_is_removed(client, make):
    contact = make.contact()
    activity = make.activity(contact_id=contact["id"], follow_up_date="2027-01-05")
    body = {"type": "note", "description": "x", "occurred_at": "2026-12-20T10:00:00", "contact_id": contact["id"]}
    assert client.put(f"/api/activities/{activity['id']}", json=body).json()["follow_up_date"] is None
    assert client.patch(f"/api/activities/{activity['id']}/follow-up", json={"done": True}).status_code == 422


def test_removing_the_follow_up_date_clears_done(client, make):
    contact = make.contact()
    activity = make.activity(contact_id=contact["id"], follow_up_date="2027-01-05")
    client.patch(f"/api/activities/{activity['id']}/follow-up", json={"done": True})
    body = {"type": "note", "description": "x", "occurred_at": "2026-12-20T10:00:00", "contact_id": contact["id"]}
    assert client.put(f"/api/activities/{activity['id']}", json=body).json()["follow_up_done"] is False


def test_follow_up_rejects_a_body_without_done(client, make):
    contact = make.contact()
    activity = make.activity(contact_id=contact["id"], follow_up_date="2027-01-05")
    assert client.patch(f"/api/activities/{activity['id']}/follow-up", json={}).status_code == 422


@pytest.mark.parametrize("phone", ["12345678901234567890", "555 0100", "+1 (415) 555-0134"])
def test_contacts_accept_phones_with_7_to_20_digits(client, make, phone):
    org = make.org()
    make.contact(org=org, phone=phone)


@pytest.mark.parametrize(
    "phone", ["( ) - . + ----", "123456", "123456789012345678901", "555-0100x", "+1 (415) 555-0134 0000 1111"]
)
def test_contacts_refuse_phones_that_are_not_7_to_20_digits(client, make, phone):
    org = make.org()
    response = client.post(
        "/api/contacts", json={"name": "A", "email": "a@b.co", "organization_id": org["id"], "phone": phone}
    )
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "phone"]
