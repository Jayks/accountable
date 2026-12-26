from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from backend.app.core import clock
from backend.app.main import create_app

TODAY = datetime(2026, 12, 26, 14, 30)


@pytest.fixture(autouse=True)
def fixed_clock():
    clock.set_start(TODAY, freeze=True)
    yield
    clock.set_start(None)


@pytest.fixture
def db_file(tmp_path, monkeypatch):
    """An existing, empty database file, so the app doesn't load the sample data into it."""
    path = tmp_path / "test.db"
    path.touch()
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    return path


@pytest.fixture
def new_db_path(tmp_path, monkeypatch):
    """A path with no file yet: the app treats it as a new database."""
    path = tmp_path / "new.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    return path


@pytest.fixture
def client(db_file):
    with TestClient(create_app()) as c:
        yield c


class Factory:
    """Small helpers that create records through the API."""

    def __init__(self, client: TestClient):
        self.client = client
        self.n = 0

    def _post(self, path: str, body: dict) -> dict:
        response = self.client.post(path, json=body)
        assert response.status_code == 201, response.text
        return response.json()

    def org(self, **kw) -> dict:
        self.n += 1
        return self._post("/api/organizations", {"name": f"Org {self.n}", **kw})

    def contact(self, org: dict | None = None, **kw) -> dict:
        self.n += 1
        org = org or self.org()
        return self._post(
            "/api/contacts",
            {"name": f"Contact {self.n}", "email": f"c{self.n}@example.com", "organization_id": org["id"], **kw},
        )

    def deal(self, org: dict | None = None, contact: dict | None = None, **kw) -> dict:
        self.n += 1
        org = org or self.org()
        contact = contact or self.contact(org)
        body = {
            "name": f"Deal {self.n}",
            "organization_id": org["id"],
            "contact_id": contact["id"],
            "stage": "new",
            "value": 10000,
            "close_date": "2027-01-15",
            **kw,
        }
        return self._post("/api/deals", body)

    def activity(self, **kw) -> dict:
        body = {"type": "note", "description": "Something happened", "occurred_at": "2026-12-20T10:00:00", **kw}
        return self._post("/api/activities", body)


@pytest.fixture
def make(client) -> Factory:
    return Factory(client)
