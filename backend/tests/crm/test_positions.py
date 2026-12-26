from datetime import date, timedelta

TODAY = date(2026, 12, 26)


def column(client, stage):
    deals = [d for d in client.get("/api/deals").json() if d["stage"] == stage]
    deals.sort(key=lambda d: d["position"])
    assert [d["position"] for d in deals] == list(range(len(deals))), "positions must be contiguous"
    return [d["name"] for d in deals]


def move(client, deal, stage, index):
    r = client.post(f"/api/deals/{deal['id']}/move", json={"stage": stage, "index": index})
    assert r.status_code == 200, r.text


def five(make, stage="new", **kw):
    org = make.org()
    contact = make.contact(org)
    return [make.deal(org, contact, name=n, stage=stage, **kw) for n in "ABCDE"]


def test_new_deals_go_to_the_top(client, make):
    five(make)
    assert column(client, "new") == ["E", "D", "C", "B", "A"]


def test_a_deal_created_in_another_stage_goes_to_the_top_of_that_stage(client, make):
    five(make, "qualified")
    assert column(client, "qualified")[0] == "E"
    assert column(client, "new") == []


def test_move_down_within_a_column_lands_exactly_where_dropped(client, make):
    a, b, c, d, e = five(make)  # E D C B A
    move(client, e, "new", 3)  # taken out of the top, it ends up fourth
    assert column(client, "new") == ["D", "C", "B", "E", "A"]


def test_move_up_within_a_column(client, make):
    a, *_ = five(make)  # E D C B A
    move(client, a, "new", 1)
    assert column(client, "new") == ["E", "A", "D", "C", "B"]


def test_to_the_top_and_to_the_bottom(client, make):
    a, b, c, d, e = five(make)
    move(client, a, "new", 0)
    assert column(client, "new") == ["A", "E", "D", "C", "B"]
    move(client, a, "new", 4)
    assert column(client, "new") == ["E", "D", "C", "B", "A"]
    move(client, e, "new", 99)  # past the end means the bottom
    assert column(client, "new") == ["D", "C", "B", "A", "E"]


def test_between_columns_renumbers_both(client, make):
    a, b, c, d, e = five(make)
    other = make.deal(stage="qualified", name="Q")
    move(client, c, "qualified", 1)
    assert column(client, "new") == ["E", "D", "B", "A"]
    assert column(client, "qualified") == ["Q", "C"]
    move(client, other, "qualified", 0)  # unchanged order is fine
    assert column(client, "qualified") == ["Q", "C"]


def test_a_stage_change_without_a_drag_goes_to_the_top(client, make):
    five(make, "qualified")
    a = make.deal(name="X", stage="new")
    body = {k: a[k] for k in ("name", "organization_id", "contact_id", "value", "close_date")}
    client.put(f"/api/deals/{a['id']}", json={**body, "stage": "qualified"})
    assert column(client, "qualified")[0] == "X" and column(client, "new") == []


def test_reopening_a_closed_deal_puts_it_at_the_top_of_its_new_column(client, make):
    five(make, "new")
    won = make.deal(name="W", stage="won", probability=100)
    move(client, won, "new", 0)
    client.post(f"/api/deals/{won['id']}/move", json={"stage": "won", "index": 0})
    body = {k: won[k] for k in ("name", "organization_id", "contact_id", "value", "close_date")}
    client.put(f"/api/deals/{won['id']}", json={**body, "stage": "new", "probability": 10})
    assert column(client, "new")[0] == "W"


def test_deleting_a_deal_renumbers_its_column(client, make):
    a, b, c, d, e = five(make)
    client.delete(f"/api/deals/{c['id']}")
    assert column(client, "new") == ["E", "D", "B", "A"]


def closed(make, stage, days_ago, name):
    return make.deal(name=name, stage=stage, close_date=(TODAY - timedelta(days=days_ago)).isoformat())


def test_closed_sections_count_only_the_cards_on_show(client, make):
    org = make.org()
    contact = make.contact(org)
    kw = dict(org=org, contact=contact)
    old2 = make.deal(name="old2", stage="won", close_date="2026-03-01", **kw)
    old1 = make.deal(name="old1", stage="won", close_date="2026-02-01", **kw)
    w3 = make.deal(name="w3", stage="won", close_date="2026-12-01", **kw)
    w2 = make.deal(name="w2", stage="won", close_date="2026-12-10", **kw)
    w1 = make.deal(name="w1", stage="won", close_date="2026-12-20", **kw)
    assert column(client, "won") == ["w1", "w2", "w3", "old1", "old2"]  # newest created first; hidden ones follow
    new = make.deal(name="N", stage="new", **kw)
    move(client, new, "won", 1)  # between w1 and w2, counting only the three on show
    assert column(client, "won") == ["w1", "N", "w2", "w3", "old1", "old2"]
    move(client, w3, "won", 0)
    assert column(client, "won") == ["w3", "w1", "N", "w2", "old1", "old2"]
    move(client, w3, "won", 99)  # the bottom of the visible cards, still above the hidden ones
    assert column(client, "won") == ["w1", "N", "w2", "w3", "old1", "old2"]


def test_the_lost_section_works_the_same_way(client, make):
    a = closed(make, "lost", 5, "a")
    b = closed(make, "lost", 6, "b")
    move(client, a, "lost", 1)
    assert column(client, "lost") == ["b", "a"]


def test_moving_a_deal_in_from_the_hidden_range_is_visible_after_a_move_to_won(client, make):
    deal = make.deal(name="D", close_date="2026-01-01")
    move(client, deal, "won", 0)
    assert client.get(f"/api/deals/{deal['id']}").json()["close_date"] == "2026-12-26"
    assert column(client, "won") == ["D"]
