def test_create_get_update(client):
    created = client.post(
        "/api/organizations",
        json={"name": "Northwind", "industry": "Logistics", "website": "northwind.example.com", "notes": "Big"},
    )
    assert created.status_code == 201
    org = created.json()
    assert org["website"] == "https://northwind.example.com"
    updated = client.put(f"/api/organizations/{org['id']}", json={"name": "Northwind Freight"}).json()
    assert updated["name"] == "Northwind Freight" and updated["industry"] is None
    assert client.get(f"/api/organizations/{org['id']}").json()["name"] == "Northwind Freight"


def test_list_extras_count_contacts_and_open_deals(client, make):
    org = make.org()
    c = make.contact(org)
    make.contact(org)
    make.deal(org, c, value=40000)
    make.deal(org, c, value=10000, stage="negotiation")
    make.deal(org, c, value=99999, stage="won")
    make.deal(org, c, value=88888, stage="lost")
    row = next(o for o in client.get("/api/organizations").json() if o["id"] == org["id"])
    assert (row["contact_count"], row["open_deal_count"], row["open_value"]) == (2, 2, 50000)


def test_list_is_sorted_by_name_ignoring_case(client, make):
    for name in ["banana", "Apple", "cherry"]:
        make.org(name=name)
    assert [o["name"] for o in client.get("/api/organizations").json()] == ["Apple", "banana", "cherry"]


def test_detail_has_contacts_deals_and_open_figures(client, make):
    org = make.org()
    c = make.contact(org)
    make.deal(org, c, value=20000, stage="qualified")  # 25% -> 5000
    make.deal(org, c, value=10000, stage="proposal")  # 50% -> 5000
    detail = client.get(f"/api/organizations/{org['id']}").json()
    assert len(detail["contacts"]) == 1 and len(detail["deals"]) == 2
    assert detail["open_value"] == 30000 and detail["open_expected"] == 10000


def test_delete_removes_the_organization(client, make):
    org = make.org()
    assert client.delete(f"/api/organizations/{org['id']}").status_code == 204
    assert client.get(f"/api/organizations/{org['id']}").status_code == 404


def test_open_expected_is_the_sum_of_the_deals_rounded_expected_revenue(client, make):
    org = make.org()
    make.deal(org=org, value=1010, probability=50)  # 505
    make.deal(org=org, value=1001, probability=50)  # 500.5 rounds half up to 501
    detail = client.get(f"/api/organizations/{org['id']}").json()
    assert detail["open_expected"] == 1006
