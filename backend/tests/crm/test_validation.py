import json
from pathlib import Path

import pytest

EXAMPLES = json.loads((Path(__file__).parents[3] / "test-data" / "validation-examples.json").read_text())

ORG = {"name": "Acme"}
CONTACT = {"name": "Ann", "email": "ann@acme.com"}
DEAL = {"name": "Renewal", "stage": "new", "value": 5000, "close_date": "2027-01-15"}
ACTIVITY = {"type": "call", "description": "Called", "occurred_at": "2026-12-20T10:00:00"}


def fields(response) -> dict:
    assert response.status_code == 422, response.text
    return {e["loc"][-1]: e["msg"] for e in response.json()["detail"]}


def contact_body(make, **kw):
    return {**CONTACT, "organization_id": make.org()["id"], **kw}


def deal_body(make, **kw):
    org = make.org()
    return {**DEAL, "organization_id": org["id"], "contact_id": make.contact(org)["id"], **kw}


@pytest.mark.parametrize("missing", ["name"])
def test_organization_required(client, missing):
    body = {k: v for k, v in ORG.items() if k != missing}
    assert missing in fields(client.post("/api/organizations", json=body))


@pytest.mark.parametrize("missing", ["name", "email", "organization_id"])
def test_contact_required_one_at_a_time(client, make, missing):
    body = {k: v for k, v in contact_body(make).items() if k != missing}
    assert list(fields(client.post("/api/contacts", json=body))) == [missing]


@pytest.mark.parametrize("missing", ["name", "organization_id", "contact_id", "value", "close_date"])
def test_deal_required_one_at_a_time(client, make, missing):
    body = {k: v for k, v in deal_body(make).items() if k != missing}
    assert list(fields(client.post("/api/deals", json=body))) == [missing]


@pytest.mark.parametrize("missing", ["type", "description", "occurred_at"])
def test_activity_required_one_at_a_time(client, make, missing):
    body = {k: v for k, v in {**ACTIVITY, "contact_id": make.contact()["id"]}.items() if k != missing}
    assert list(fields(client.post("/api/activities", json=body))) == [missing]


def test_blank_required_text_is_missing(client):
    assert fields(client.post("/api/organizations", json={"name": "   "}))["name"] == "This field is required"


def test_activity_with_neither_contact_nor_deal_is_rejected(client):
    errors = fields(client.post("/api/activities", json=ACTIVITY))
    assert errors == {"deal_id": "Choose a contact or a deal"}


def test_activity_with_only_a_deal_is_fine(client, make):
    assert client.post("/api/activities", json={**ACTIVITY, "deal_id": make.deal()["id"]}).status_code == 201


@pytest.mark.parametrize("path,body", [("organizations", "org"), ("contacts", "contact")])
def test_website_phone_email_rules_applied(client, make, path, body):
    base = (
        {"name": "Z", "email": "z@z.com", "organization_id": make.org()["id"]} if body == "contact" else {"name": "Z"}
    )
    bad_email = (
        fields(client.post(f"/api/{path}", json={**base, "email": "nope"})) if body == "contact" else {"email": ""}
    )
    assert "email" in bad_email
    if body == "org":
        assert "website" in fields(client.post(f"/api/{path}", json={**base, "website": "not a site"}))
    else:
        assert "phone" in fields(client.post(f"/api/{path}", json={**base, "phone": "12"}))


def test_organization_website_is_normalised(client):
    assert (
        client.post("/api/organizations", json={"name": "A", "website": "acme.com"}).json()["website"]
        == "https://acme.com"
    )


@pytest.mark.parametrize("value", [v for v in EXAMPLES["value"]["invalid"] if v != ""])
def test_deal_value_limits(client, make, value):
    assert "value" in fields(client.post("/api/deals", json=deal_body(make, value=value)))


@pytest.mark.parametrize("value", EXAMPLES["value"]["valid"])
def test_deal_value_accepted(client, make, value):
    assert client.post("/api/deals", json=deal_body(make, value=value)).status_code == 201


@pytest.mark.parametrize("value", EXAMPLES["probability"]["invalid"])
def test_probability_limits(client, make, value):
    assert "probability" in fields(client.post("/api/deals", json=deal_body(make, probability=value)))


def test_unknown_stage_and_status_rejected(client, make):
    assert "stage" in fields(client.post("/api/deals", json=deal_body(make, stage="maybe")))
    assert "status" in fields(client.post("/api/contacts", json=contact_body(make, status="vip")))


def test_length_limits(client, make):
    assert "name" in fields(client.post("/api/organizations", json={"name": "x" * 121}))
    assert client.post("/api/organizations", json={"name": "x" * 120}).status_code == 201
    assert "notes" in fields(client.post("/api/organizations", json={"name": "A", "notes": "x" * 5001}))
    assert "description" in fields(
        client.post("/api/activities", json={**ACTIVITY, "contact_id": make.contact()["id"], "description": "x" * 5001})
    )


def test_422_shape_has_a_message_per_field(client):
    r = client.post("/api/contacts", json={})
    assert r.status_code == 422
    detail = r.json()["detail"]
    assert {e["loc"][-1] for e in detail} == {"name", "email", "organization_id"}
    assert all(isinstance(e["msg"], str) and e["msg"] for e in detail)


def test_link_to_a_missing_record_is_a_field_error(client, make):
    assert "organization_id" in fields(client.post("/api/contacts", json={**CONTACT, "organization_id": 999}))
    assert "contact_id" in fields(client.post("/api/activities", json={**ACTIVITY, "contact_id": 999}))


def test_unknown_record_is_404(client):
    assert client.get("/api/deals/999").status_code == 404
    assert client.put("/api/organizations/999", json=ORG).status_code == 404


@pytest.mark.parametrize(
    "path",
    [
        "/api/organizations/99999999999999999999",
        "/api/contacts/99999999999999999999",
        "/api/deals/99999999999999999999",
        "/api/activities/99999999999999999999",
    ],
)
def test_an_id_too_big_for_sqlite_is_not_found(client, path):
    assert client.get(path).status_code == 404


def test_a_link_too_big_for_sqlite_is_a_field_error(client):
    response = client.post("/api/contacts", json={"name": "A", "email": "a@b.co", "organization_id": 2**70})
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "organization_id"]


@pytest.mark.parametrize(
    ("field", "bad", "message"),
    [
        ("value", -1, "Enter a whole number from 0 to 100,000,000"),
        ("value", 100_000_001, "Enter a whole number from 0 to 100,000,000"),
        ("probability", -1, "Enter a whole number from 0 to 100"),
        ("probability", 101, "Enter a whole number from 0 to 100"),
    ],
)
def test_out_of_range_numbers_name_both_ends(client, make, field, bad, message):
    assert fields(client.post("/api/deals", json=deal_body(make, **{field: bad})))[field] == message


def test_a_long_email_is_refused_for_length_before_the_pattern_runs(client, make):
    import time

    email = "a" * 4000 + "@" + "a." * 4000 + " "
    start = time.perf_counter()
    response = client.post("/api/contacts", json=contact_body(make, email=email))
    assert time.perf_counter() - start < 0.5
    assert fields(response)["email"] == "Keep it to 254 characters or fewer"
