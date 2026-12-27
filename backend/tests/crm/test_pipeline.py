def move(client, deal, stage, index=0, **kw):
    r = client.post(f"/api/deals/{deal['id']}/move", json={"stage": stage, "index": index, **kw})
    assert r.status_code == 200, r.text
    return r.json()


def put(client, deal, **kw):
    body = {
        "name": deal["name"],
        "organization_id": deal["organization_id"],
        "contact_id": deal["contact_id"],
        "stage": deal["stage"],
        "value": deal["value"],
        "probability": deal["probability"],
        "close_date": deal["close_date"],
        "lost_reason": deal["lost_reason"],
        **kw,
    }
    r = client.put(f"/api/deals/{deal['id']}", json=body)
    assert r.status_code == 200, r.text
    return r.json()


def stage_changes(client, deal):
    return [e for e in client.get(f"/api/deals/{deal['id']}/timeline").json() if e["kind"] == "stage_change"]


def test_move_sets_the_usual_probability(client, make):
    deal = make.deal(stage="new")
    assert deal["probability"] == 10
    for stage, expected in [("qualified", 25), ("proposal", 50), ("negotiation", 75), ("won", 100), ("lost", 0)]:
        assert move(client, deal, stage)["probability"] == expected


def test_a_hand_set_probability_is_kept_until_the_next_stage_change(client, make):
    deal = make.deal(stage="new")
    deal = put(client, deal, probability=33)
    assert deal["probability"] == 33
    assert put(client, deal, name="Renamed")["probability"] == 33
    assert move(client, deal, "new", index=0)["probability"] == 33  # a move within the stage keeps it
    assert move(client, deal, "qualified")["probability"] == 25


def test_put_with_a_changed_stage_saves_the_probability_it_is_sent(client, make):
    deal = make.deal(stage="new")
    assert put(client, deal, stage="proposal", probability=42)["probability"] == 42


def test_put_with_a_changed_stage_and_no_probability_uses_the_usual_one(client, make):
    deal = make.deal(stage="new")
    body = {k: deal[k] for k in ("name", "organization_id", "contact_id", "value", "close_date")}
    assert client.put(f"/api/deals/{deal['id']}", json={**body, "stage": "negotiation"}).json()["probability"] == 75


def test_move_to_won_or_lost_sets_the_close_date_to_today(client, make):
    won = move(client, make.deal(close_date="2027-03-01"), "won")
    lost = move(client, make.deal(close_date="2027-03-01"), "lost")
    assert won["close_date"] == lost["close_date"] == "2026-12-26"


def test_put_saves_the_close_date_it_is_sent(client, make):
    deal = make.deal(close_date="2027-03-01")
    assert put(client, deal, stage="won", probability=100, close_date="2026-12-01")["close_date"] == "2026-12-01"


def test_reopening_keeps_the_close_date_and_clears_the_lost_reason(client, make):
    deal = move(client, make.deal(), "lost", lost_reason="Too expensive")
    assert deal["lost_reason"] == "Too expensive"
    reopened = move(client, deal, "negotiation")
    assert reopened["close_date"] == "2026-12-26" and reopened["lost_reason"] is None
    via_put = put(client, move(client, deal, "lost", lost_reason="Again"), stage="new", probability=10)
    assert via_put["lost_reason"] is None and via_put["close_date"] == "2026-12-26"


def test_lost_reason_is_saved_on_lost_only(client, make):
    deal = make.deal()
    assert move(client, deal, "qualified", lost_reason="ignored")["lost_reason"] is None
    assert move(client, deal, "lost", lost_reason="  Went with a rival ")["lost_reason"] == "Went with a rival"
    assert move(client, make.deal(), "lost")["lost_reason"] is None  # reason is optional


def test_put_keeps_the_lost_reason_only_when_the_stage_is_lost(client, make):
    deal = make.deal()
    lost = put(client, deal, stage="lost", probability=0, lost_reason="Budget frozen")
    assert lost["lost_reason"] == "Budget frozen"
    assert put(client, lost, lost_reason="Edited")["lost_reason"] == "Edited"
    assert put(client, lost, stage="new", probability=10, lost_reason="stale")["lost_reason"] is None


def test_one_stage_change_record_per_change_with_the_lost_reason(client, make):
    deal = make.deal(stage="proposal")
    move(client, deal, "negotiation")
    move(client, deal, "lost", lost_reason="Budget")
    changes = stage_changes(client, deal)
    assert [(c["from_stage"], c["to_stage"], c["lost_reason"]) for c in changes] == [
        ("negotiation", "lost", "Budget"),
        ("proposal", "negotiation", None),
    ]
    assert changes[0]["text"] == "Moved from Negotiation to Lost"


def test_no_record_for_a_move_within_a_stage(client, make):
    a, b = make.deal(), make.deal()
    move(client, a, "new", index=1)
    put(client, b, name="Renamed")
    assert stage_changes(client, a) == [] and stage_changes(client, b) == []


def test_put_with_a_changed_stage_records_it(client, make):
    deal = make.deal()
    put(client, deal, stage="qualified", probability=25)
    assert len(stage_changes(client, deal)) == 1


def test_move_validates_only_what_it_changes(client, make):
    deal = make.deal()
    assert client.post(f"/api/deals/{deal['id']}/move", json={"stage": "nope", "index": 0}).status_code == 422
    assert client.post(f"/api/deals/{deal['id']}/move", json={"stage": "new", "index": -1}).status_code == 422
    assert client.post("/api/deals/999/move", json={"stage": "new", "index": 0}).status_code == 404
