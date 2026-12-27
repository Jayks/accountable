def search(client, q):
    r = client.get("/api/search", params={"q": q})
    assert r.status_code == 200
    return r.json()


def test_case_insensitive_and_anywhere_in_the_name(client, make):
    org = make.org(name="Northwind Freight")
    make.contact(org, name="Ann Northcott")
    make.deal(org, name="Renewal north")
    result = search(client, "NORTH")
    assert [o["name"] for o in result["organizations"]] == ["Northwind Freight"]
    assert [c["name"] for c in result["contacts"]] == ["Ann Northcott"]
    assert [d["name"] for d in result["deals"]] == ["Renewal north"]
    assert [o["name"] for o in search(client, "freight")["organizations"]] == ["Northwind Freight"]


def test_from_one_character(client, make):
    make.org(name="Zeta")
    assert [o["name"] for o in search(client, "z")["organizations"]] == ["Zeta"]


def test_nothing_for_an_empty_query(client, make):
    make.org()
    assert search(client, "  ") == {"organizations": [], "contacts": [], "deals": []}


def test_at_most_five_per_kind(client, make):
    for i in range(7):
        make.org(name=f"Match {i}")
    assert len(search(client, "match")["organizations"]) == 5


def test_context_fields_are_present(client, make):
    org = make.org(name="Acme", industry="Retail")
    ann = make.contact(org, name="Ann")
    make.deal(org, ann, name="Big deal", stage="proposal", value=48500)
    result = search(client, "a")
    assert result["organizations"][0]["industry"] == "Retail"
    assert result["contacts"][0]["organization_name"] == "Acme"
    deal = result["deals"][0]
    assert (deal["stage"], deal["value"], deal["organization_name"]) == ("proposal", 48500, "Acme")


def test_percent_and_underscore_are_literal(client, make):
    make.org(name="100% Fresh")
    make.org(name="Plain")
    assert [o["name"] for o in search(client, "%")["organizations"]] == ["100% Fresh"]
    assert search(client, "_")["organizations"] == []


def test_search_folds_case_beyond_ascii(client, make):
    make.org(name="École Norde")
    for q in ("École", "éco", "ÉCO", "norde"):
        assert [o["name"] for o in client.get("/api/search", params={"q": q}).json()["organizations"]] == [
            "École Norde"
        ], q
