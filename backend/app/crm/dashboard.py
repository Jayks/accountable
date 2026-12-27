"""Every dashboard figure in one response (R10, C7, C8)."""

from datetime import date, timedelta
from typing import TypedDict

from fastapi import APIRouter
from sqlalchemy import Connection, select

from backend.app.core import clock
from backend.app.core.db import Conn
from backend.app.crm import stages, timelines
from backend.app.crm.tables import activities, deals

router = APIRouter(tags=["dashboard"])

UPCOMING_DAYS = 14
RECENT_COUNT = 5


class MonthFigures(TypedDict):
    month: str
    won_count: int
    won_value: int
    lost_count: int


def _month_start(d: date, back: int = 0) -> date:
    index = d.year * 12 + (d.month - 1) - back
    return date(index // 12, index % 12 + 1, 1)


def _month_key(d: date) -> str:
    return f"{d.year}-{d.month:02d}"


def _months(conn: Connection, today: date) -> list[MonthFigures]:
    """12 months ending with the current one, zero-filled.

    A closed deal counts in the month it closed. The form can save a Won or Lost deal with a close
    date after today (concern 23); it has already closed, so it counts in the current month.
    """
    buckets: dict[str, MonthFigures] = {}
    for back in range(11, -1, -1):
        key = _month_key(_month_start(today, back))
        buckets[key] = {"month": key, "won_count": 0, "won_value": 0, "lost_count": 0}
    rows = conn.execute(
        select(deals.c.stage, deals.c.value, deals.c.close_date).where(deals.c.stage.in_(stages.CLOSED_KEYS))
    ).all()
    for r in rows:
        bucket = buckets.get(_month_key(min(r.close_date, today)))
        if bucket is None:
            continue
        if r.stage == "won":
            bucket["won_count"] += 1
            bucket["won_value"] += r.value
        else:
            bucket["lost_count"] += 1
    return list(buckets.values())


def _year_before(today: date) -> date:
    """The same day a year earlier (Feb 28 for Feb 29)."""
    try:
        return today.replace(year=today.year - 1)
    except ValueError:
        return today.replace(year=today.year - 1, day=28)


def _closed_in_last_year(rows, today: date) -> tuple[int, int]:
    """Won and lost counts over deals closed in the last 12 months, rolling, for the win rate (R10.1).

    The charts use whole calendar months; the win rate doesn't, so early in a month it still covers
    a full year. A close date after today counts as today (R10.3a).
    """
    cutoff = _year_before(today)
    recent = [r for r in rows if r.stage in stages.CLOSED_KEYS and min(r.close_date, today) > cutoff]
    return sum(1 for r in recent if r.stage == "won"), sum(1 for r in recent if r.stage == "lost")


def _funnel(rows) -> list[dict]:
    """Concern 7: value reaching a stage = deals at it or any later open stage, plus Won. Lost is left out."""
    funnel = []
    for i, key in enumerate(stages.OPEN_KEYS):
        reaching = [r for r in rows if r.stage in stages.OPEN_KEYS[i:] or r.stage == "won"]
        funnel.append({"stage": key, "count": len(reaching), "value": sum(r.value for r in reaching)})
    won = [r for r in rows if r.stage == "won"]
    funnel.append({"stage": "won", "count": len(won), "value": sum(r.value for r in won)})
    return funnel


def _follow_ups(conn: Connection, today: date) -> list[dict]:
    rows = conn.execute(
        timelines._activity_query()
        .where(
            activities.c.follow_up_date.is_not(None),
            activities.c.follow_up_done.is_(False),
            activities.c.follow_up_date <= today + timedelta(days=UPCOMING_DAYS),
        )
        .order_by(activities.c.follow_up_date, activities.c.id)
    ).all()
    result = []
    for r in rows:
        e = timelines._activity_entry(r)
        result.append(
            {
                "activity_id": r.id,
                "date": r.follow_up_date,
                "overdue": e["overdue"],
                "description": r.description,
                "contact": e["contact"],
                "deal": e["deal"],
                "organization": e["organization"],
            }
        )
    return result  # overdue dates are the earliest, so overdue come first


@router.get("/dashboard")
def dashboard(conn: Conn) -> dict:
    today = clock.today()
    all_deals = conn.execute(select(deals.c.stage, deals.c.value, deals.c.probability, deals.c.close_date)).all()
    open_deals = [d for d in all_deals if stages.is_open(d.stage)]
    months = _months(conn, today)
    won_12, lost_12 = _closed_in_last_year(all_deals, today)

    current, previous = months[-1], months[-2]
    return {
        "open": {
            "count": len(open_deals),
            "value": sum(d.value for d in open_deals),
            "expected": sum(stages.expected(d.value, d.probability) for d in open_deals),
            "late_count": sum(1 for d in open_deals if d.close_date < today),
            "by_stage": [
                {
                    "stage": key,
                    "count": sum(1 for d in open_deals if d.stage == key),
                    "value": sum(d.value for d in open_deals if d.stage == key),
                }
                for key in stages.OPEN_KEYS
            ],
        },
        "won_this_month": {
            "count": current["won_count"],
            "value": current["won_value"],
            "last_month_value": previous["won_value"],
        },
        "win_rate": won_12 / (won_12 + lost_12) if won_12 + lost_12 else None,
        "won_12": won_12,
        "lost_12": lost_12,
        "months": months,
        "funnel": _funnel(all_deals),
        "follow_ups": _follow_ups(conn, today),
        "recent": timelines.recent(conn, RECENT_COUNT),
    }
