"""Stage moves and card positions. No routes: deals.py calls these.

Positions are per stage, 0 at the top, and always contiguous. The Won and Lost
columns show only deals closed in the last 90 days, so a drop index there counts
only the cards on show (concern 16); hidden deals stay after them.
"""

from collections.abc import Sequence
from datetime import date, timedelta

from sqlalchemy import Connection, Row, insert, select, update

from backend.app.core import clock
from backend.app.crm import stages
from backend.app.crm.tables import deals, stage_changes


def _column(conn: Connection, stage: str, exclude_id: int | None = None) -> tuple[Sequence[Row], Sequence[Row]]:
    """(visible, hidden) rows of a stage's column, in order, without `exclude_id`."""
    query = select(deals.c.id, deals.c.position, deals.c.close_date).where(deals.c.stage == stage)
    if exclude_id is not None:
        query = query.where(deals.c.id != exclude_id)
    rows = conn.execute(query.order_by(deals.c.position, deals.c.id.desc())).all()
    if stages.is_open(stage):
        return rows, []
    cutoff = clock.today() - timedelta(days=stages.CLOSED_VISIBLE_DAYS)
    return [r for r in rows if r.close_date >= cutoff], [r for r in rows if r.close_date < cutoff]


def _write_positions(conn: Connection, ordered: list[tuple[int, int | None]]) -> None:
    """ordered: (deal id, current position or None) in the new order; writes only what changed."""
    for position, (deal_id, current) in enumerate(ordered):
        if current != position:
            conn.execute(update(deals).where(deals.c.id == deal_id).values(position=position))


def renumber(conn: Connection, stage: str) -> None:
    """Close the gaps in a column, keeping its order."""
    rows = conn.execute(
        select(deals.c.id, deals.c.position).where(deals.c.stage == stage).order_by(deals.c.position, deals.c.id.desc())
    ).all()
    _write_positions(conn, [(r.id, r.position) for r in rows])


def place(conn: Connection, deal_id: int, stage: str, index: int | None) -> None:
    """Put a deal (already saved with `stage`) at `index` among the visible cards; None is the top."""
    visible, hidden = _column(conn, stage, exclude_id=deal_id)
    own = conn.execute(select(deals.c.position).where(deals.c.id == deal_id)).scalar_one()
    at = 0 if index is None else max(0, min(index, len(visible)))
    order = [(r.id, r.position) for r in visible[:at]]
    order.append((deal_id, own))
    order += [(r.id, r.position) for r in visible[at:]]
    order += [(r.id, r.position) for r in hidden]
    _write_positions(conn, order)


def add_to_top(conn: Connection, deal_id: int, stage: str) -> None:
    """A new deal goes to the top of its stage's column (R7.7)."""
    conn.execute(update(deals).where(deals.c.id == deal_id).values(position=-1))
    place(conn, deal_id, stage, None)


def reposition(conn: Connection, deal_id: int, stage: str, index: int) -> None:
    """Move within a stage: no stage change (R7.4)."""
    place(conn, deal_id, stage, index)


def change_stage(
    conn: Connection,
    deal,
    new_stage: str,
    *,
    probability: int,
    close_date: date,
    lost_reason: str | None,
    index: int | None = None,
    other: dict | None = None,
) -> None:
    """The one stage-move function, used by `move` and by `PUT` when the stage changes.

    Saves the probability and close date it is given (callers decide them: concerns 19, 23),
    keeps the lost reason only for Lost, records the stage change, and places the card at
    `index` in its new column (None: the top, concern 21).
    """
    now = clock.now()
    reason = lost_reason if new_stage == "lost" else None
    conn.execute(
        update(deals)
        .where(deals.c.id == deal.id)
        .values(
            **(other or {}),
            stage=new_stage,
            probability=probability,
            close_date=close_date,
            lost_reason=reason,
            position=-1,
            updated_at=now,
        )
    )
    conn.execute(
        insert(stage_changes).values(
            deal_id=deal.id, from_stage=deal.stage, to_stage=new_stage, lost_reason=reason, changed_at=now
        )
    )
    renumber(conn, deal.stage)
    place(conn, deal.id, new_stage, index)
