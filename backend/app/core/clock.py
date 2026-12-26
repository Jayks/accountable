"""Today and now, as local dates and times (concern 11).

Every date rule calls these, never date.today() directly. In tests,
ACCOUNTABLE_NOW sets the moment the clock starts from, and it runs on from there.
"""

import time
from datetime import date, datetime

from backend.app.core import config

_start_wall = time.monotonic()
_override: datetime | None = None


def set_start(moment: datetime | None) -> None:
    """Start the clock at `moment` (None: use the real time). Used by tests."""
    global _override, _start_wall
    _override = moment
    _start_wall = time.monotonic()


def _configured() -> datetime | None:
    return _override or config.test_now()


def now() -> datetime:
    start = _configured()
    if start is None:
        return datetime.now().replace(microsecond=0)
    elapsed = time.monotonic() - _start_wall
    from datetime import timedelta

    return (start + timedelta(seconds=elapsed)).replace(microsecond=0)


def today() -> date:
    return now().date()
