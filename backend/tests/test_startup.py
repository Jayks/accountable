import pytest
from fastapi.testclient import TestClient
from sqlalchemy import inspect

from backend.app.core.db import make_engine
from backend.app.crm import seed
from backend.app.main import create_app


def test_tables_created_on_start(db_file):
    with TestClient(create_app()):
        pass
    names = set(inspect(make_engine(db_file)).get_table_names())
    assert {"organizations", "contacts", "deals", "activities", "stage_changes"} <= names


def test_accountable_db_is_respected(db_file):
    with TestClient(create_app()):
        pass
    assert db_file.exists()


def test_data_survives_a_second_app_instance(db_file):
    with TestClient(create_app()) as first:
        created = first.post("/api/organizations", json={"name": "Northwind"}).json()
    with TestClient(create_app()) as second:
        assert second.get(f"/api/organizations/{created['id']}").json()["name"] == "Northwind"


def test_foreign_keys_are_on(db_file):
    app = create_app()
    with TestClient(app):
        engine = app.state.engine
        with engine.begin() as conn:
            assert conn.exec_driver_sql("PRAGMA foreign_keys").scalar() == 1


def test_error_rolls_the_transaction_back(client, make):
    org = make.org()
    # a deal pointing at a missing contact is rejected and leaves nothing behind
    r = client.post(
        "/api/deals",
        json={
            "name": "X",
            "organization_id": org["id"],
            "contact_id": 999,
            "stage": "new",
            "value": 1,
            "close_date": "2027-01-01",
        },
    )
    assert r.status_code == 422
    assert client.get("/api/deals").json() == []


def counts(client):
    return {k: len(client.get(f"/api/{k}").json()) for k in ("organizations", "contacts", "deals")}


def test_sample_data_is_loaded_when_the_file_is_new(new_db_path):
    with TestClient(create_app()) as c:
        assert counts(c) == {"organizations": 16, "contacts": 50, "deals": 45}


def test_an_existing_file_is_not_filled(db_file):
    with TestClient(create_app()) as c:
        assert counts(c) == {"organizations": 0, "contacts": 0, "deals": 0}


def test_an_existing_file_with_every_record_deleted_is_not_refilled_on_restart(new_db_path):
    with TestClient(create_app()) as c:
        for kind in ("deals", "contacts", "organizations"):
            for record in c.get(f"/api/{kind}").json():
                assert c.delete(f"/api/{kind}/{record['id']}").status_code == 204
        assert counts(c) == {"organizations": 0, "contacts": 0, "deals": 0}
    with TestClient(create_app()) as again:
        assert counts(again) == {"organizations": 0, "contacts": 0, "deals": 0}


def test_a_failed_first_seed_leaves_no_file_behind(new_db_path, monkeypatch):
    def broken(_conn):
        raise RuntimeError("seed failed")

    monkeypatch.setattr(seed, "load", broken)
    with pytest.raises(RuntimeError), TestClient(create_app()):
        pass
    assert not new_db_path.exists()
    monkeypatch.undo()
    monkeypatch.setenv("ACCOUNTABLE_DB", str(new_db_path))
    with TestClient(create_app()) as c:
        assert counts(c) == {"organizations": 16, "contacts": 50, "deals": 45}


def test_requests_for_another_host_are_refused(client):
    assert client.get("/api/health", headers={"host": "evil.example"}).status_code == 400
    assert client.get("/api/health", headers={"host": "localhost:8000"}).status_code == 200
    assert client.get("/api/health", headers={"host": "127.0.0.1:5173"}).status_code == 200
    assert client.get("/api/health", headers={"host": "[::1]:8000"}).status_code == 200
