from sqlalchemy import func, select

from backend.app.crm.tables import activities, contacts, deals, organizations, stage_changes


def count(client, table):
    with client.app.state.engine.begin() as conn:
        return conn.execute(select(func.count()).select_from(table)).scalar_one()


def preview(client, kind, record):
    r = client.get(f"/api/{kind}/{record['id']}/delete-preview")
    assert r.status_code == 200
    return r.json()


def test_organization_preview_and_delete_unlink_contacts_and_deals(client, make):
    org = make.org(name="Northwind")
    c1, c2 = make.contact(org), make.contact(org)
    deal = make.deal(org, c1)
    other = make.deal()
    act = make.activity(contact_id=c1["id"], deal_id=deal["id"])
    assert preview(client, "organizations", org) == {"name": "Northwind", "contacts": 2, "deals": 1, "activities": 0}

    assert client.delete(f"/api/organizations/{org['id']}").status_code == 204
    assert client.get(f"/api/contacts/{c1['id']}").json()["organization_id"] is None
    assert client.get(f"/api/contacts/{c2['id']}").json()["organization_id"] is None
    assert client.get(f"/api/deals/{deal['id']}").json()["organization_id"] is None
    assert client.get(f"/api/deals/{other['id']}").json()["organization_id"] is not None
    assert client.get(f"/api/activities/{act['id']}").status_code == 200
    assert count(client, contacts) == 3 and count(client, deals) == 2


def test_contact_preview_and_delete(client, make):
    org = make.org()
    ann, bob = make.contact(org), make.contact(org)
    deal = make.deal(org, ann)
    only_ann = make.activity(contact_id=ann["id"])
    ann_and_deal = make.activity(contact_id=ann["id"], deal_id=deal["id"])
    only_deal = make.activity(deal_id=deal["id"])
    with_bob = make.activity(contact_id=bob["id"])
    assert preview(client, "contacts", ann) == {"name": ann["name"], "deals": 1, "activities": 1}

    assert client.delete(f"/api/contacts/{ann['id']}").status_code == 204
    assert client.get(f"/api/deals/{deal['id']}").json()["contact_id"] is None
    assert client.get(f"/api/activities/{only_ann['id']}").status_code == 404  # linked to nothing else
    survivor = client.get(f"/api/activities/{ann_and_deal['id']}").json()
    assert survivor["contact_id"] is None and survivor["deal_id"] == deal["id"]
    assert client.get(f"/api/activities/{only_deal['id']}").status_code == 200
    assert client.get(f"/api/activities/{with_bob['id']}").status_code == 200
    assert client.get(f"/api/organizations/{org['id']}").status_code == 200


def test_deal_preview_and_delete(client, make):
    org = make.org()
    ann = make.contact(org)
    deal = make.deal(org, ann)
    other = make.deal(org, ann)
    client.post(f"/api/deals/{deal['id']}/move", json={"stage": "qualified", "index": 0})
    client.post(f"/api/deals/{other['id']}/move", json={"stage": "qualified", "index": 0})
    only_deal = make.activity(deal_id=deal["id"])
    with_contact = make.activity(deal_id=deal["id"], contact_id=ann["id"])
    assert preview(client, "deals", deal) == {"name": deal["name"], "activities": 1}
    assert count(client, stage_changes) == 2

    assert client.delete(f"/api/deals/{deal['id']}").status_code == 204
    assert count(client, stage_changes) == 1  # only the other deal's
    assert client.get(f"/api/activities/{only_deal['id']}").status_code == 404
    kept = client.get(f"/api/activities/{with_contact['id']}").json()
    assert kept["deal_id"] is None and kept["contact_id"] == ann["id"]
    assert client.get(f"/api/contacts/{ann['id']}").status_code == 200
    assert client.get(f"/api/deals/{other['id']}").status_code == 200


def test_previews_for_missing_records_are_404(client):
    for kind in ("organizations", "contacts", "deals"):
        assert client.get(f"/api/{kind}/999/delete-preview").status_code == 404
        assert client.delete(f"/api/{kind}/999").status_code == 404


def test_nothing_else_is_removed(client, make):
    org = make.org()
    ann = make.contact(org)
    deal = make.deal(org, ann)
    make.activity(contact_id=ann["id"], deal_id=deal["id"])
    before = {t.name: count(client, t) for t in (organizations, contacts, deals, activities)}
    client.delete(f"/api/organizations/{org['id']}")
    after = {t.name: count(client, t) for t in (organizations, contacts, deals, activities)}
    assert after == {**before, "organizations": before["organizations"] - 1}


def test_a_failed_delete_rolls_everything_back(client, make, monkeypatch):
    """All in one transaction: an error after the first changes undoes them."""
    from backend.app.crm import deleting

    org = make.org()
    ann = make.contact(org)
    deal = make.deal(org, ann)
    activity = make.activity(deal_id=deal["id"])
    client.post(f"/api/deals/{deal['id']}/move", json={"stage": "qualified", "index": 0})

    def boom(*_a, **_k):
        raise RuntimeError("boom")

    monkeypatch.setattr(deleting.pipeline, "renumber", boom)  # runs last, after the deletes
    try:
        client.delete(f"/api/deals/{deal['id']}")
    except RuntimeError:
        pass
    assert client.get(f"/api/deals/{deal['id']}").status_code == 200
    assert client.get(f"/api/activities/{activity['id']}").status_code == 200
    assert count(client, stage_changes) == 1
