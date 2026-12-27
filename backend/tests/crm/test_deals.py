def test_create_get_update(client, make):
    org = make.org(name="Acme")
    ann = make.contact(org, name="Ann")
    r = client.post(
        "/api/deals",
        json={
            "name": "Renewal",
            "organization_id": org["id"],
            "contact_id": ann["id"],
            "stage": "proposal",
            "value": 48500,
            "close_date": "2027-02-01",
        },
    )
    assert r.status_code == 201
    deal = r.json()
    assert deal["probability"] == 50  # the stage's usual one
    assert (deal["organization_name"], deal["contact_name"]) == ("Acme", "Ann")
    body = {
        "name": "Renewal 2",
        "organization_id": org["id"],
        "contact_id": ann["id"],
        "stage": "proposal",
        "value": 50000,
        "probability": 60,
        "close_date": "2027-03-01",
    }
    updated = client.put(f"/api/deals/{deal['id']}", json=body).json()
    assert (updated["name"], updated["value"], updated["probability"], updated["close_date"]) == (
        "Renewal 2",
        50000,
        60,
        "2027-03-01",
    )


def test_expected_revenue_is_rounded_to_whole_dollars(client, make):
    deal = make.deal(value=12345, probability=25)  # 3086.25
    assert deal["expected_revenue"] == 3086
    assert make.deal(value=10, probability=25)["expected_revenue"] == 3  # 2.5 rounds up


def test_list_has_names_and_expected_revenue(client, make):
    org = make.org(name="Acme")
    make.deal(org, make.contact(org, name="Ann"), value=20000, stage="qualified")
    row = client.get("/api/deals").json()[0]
    assert (row["organization_name"], row["contact_name"], row["expected_revenue"]) == ("Acme", "Ann", 5000)


def test_list_is_sorted_by_close_date_soonest_first(client, make):
    make.deal(close_date="2027-03-01")
    make.deal(close_date="2027-01-01")
    assert [d["close_date"] for d in client.get("/api/deals").json()] == ["2027-01-01", "2027-03-01"]


def test_lost_reason_is_kept_only_when_lost(client, make):
    lost = make.deal(stage="lost", lost_reason="Too pricey", probability=0)
    assert lost["lost_reason"] == "Too pricey"
    assert make.deal(stage="new", lost_reason="ignored")["lost_reason"] is None


def test_delete(client, make):
    deal = make.deal()
    assert client.delete(f"/api/deals/{deal['id']}").status_code == 204
    assert client.get(f"/api/deals/{deal['id']}").status_code == 404
