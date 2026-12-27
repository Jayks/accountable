def test_create_get_update_list(client, make):
    org = make.org(name="Acme")
    r = client.post(
        "/api/contacts",
        json={
            "name": "Ann",
            "email": "ann@acme.com",
            "organization_id": org["id"],
            "phone": "555-0100",
            "job_title": "CTO",
            "status": "customer",
        },
    )
    assert r.status_code == 201
    contact = r.json()
    assert contact["organization_name"] == "Acme" and contact["status"] == "customer"
    updated = client.put(
        f"/api/contacts/{contact['id']}", json={"name": "Ann B", "email": "ann@acme.com", "organization_id": org["id"]}
    ).json()
    assert updated["name"] == "Ann B" and updated["phone"] is None and updated["status"] == "lead"
    assert [c["name"] for c in client.get("/api/contacts").json()] == ["Ann B"]


def test_detail_lists_the_deals_they_are_main_contact_on(client, make):
    org = make.org()
    ann, bob = make.contact(org), make.contact(org)
    mine = make.deal(org, ann)
    make.deal(org, bob)
    deals = client.get(f"/api/contacts/{ann['id']}").json()["deals"]
    assert [d["id"] for d in deals] == [mine["id"]]


def test_delete(client, make):
    contact = make.contact()
    assert client.delete(f"/api/contacts/{contact['id']}").status_code == 204
    assert client.get(f"/api/contacts/{contact['id']}").status_code == 404
