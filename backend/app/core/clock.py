"""Today and now, as local dates and times (concern 11).

Every date rule calls these, never date.today() directly. In tests, ACCOUNTABLE_NOW
sets the moment the clock starts from, and it runs on from there, so timestamps made
during a test stay in order.
"""

import time
from datetime import date, datetime, timedelta

from backend.app.core import config

_started = time.monotonic()
_start: datetime | None = None  # set by tests; otherwise ACCOUNTABLE_NOW, otherwise the real time
_frozen = False


def set_start(moment: datetime | None, freeze: bool = False) -> None:
    """Start the clock at `moment` (None: back to ACCOUNTABLE_NOW or the real time). Used by tests."""
    global _start, _started, _frozen
    _start, _started, _frozen = moment, time.monotonic(), freeze


def now() -> datetime:
    start = _start or config.test_now()
    if start is None:
        return datetime.now().replace(microsecond=0)
    elapsed = 0 if _frozen else time.monotonic() - _started
    return (start + timedelta(seconds=elapsed)).replace(microsecond=0)


def today() -> date:
    return now().date()
