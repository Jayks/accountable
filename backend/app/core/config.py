"""Environment variables."""

import os
from datetime import datetime
from pathlib import Path


def db_path() -> Path:
    path = Path(os.environ.get("ACCOUNTABLE_DB", "data/accountable.db"))
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def test_now() -> datetime | None:
    """Test-only: the moment the clock starts from, as a local ISO date-time."""
    value = os.environ.get("ACCOUNTABLE_NOW")
    return datetime.fromisoformat(value) if value else None
