"""Timelines for contacts, deals and organizations, newest first (R6.4, R6.5, R6.7).

An activity appears once on every timeline it belongs to, even when it is linked to a
contact and a deal at the same organization. Entries with the same time come newest
record first, so the order never changes between loads.
"""

from sqlalchemy import Connection, or_, select
from sqlalchemy.orm import aliased

from backend.app.core import clock
from backend.app.crm import stages
from backend.app.crm.records import get_or_404
from backend.app.crm.tables import activities, contacts, deals, organizations, stage_changes


def _ref(id_, name) -> dict | None:
    return None if id_ is None else {"id": id_, "name": name}


def _activity_query():
    deal_org = aliased(organizations)
    contact_org = aliased(organizations)
    return (
        select(
            activities,
            contacts.c.name.label("contact_name"),
            deals.c.name.label("deal_name"),
            deal_org.c.id.label("deal_org_id"),
            deal_org.c.name.label("deal_org_name"),
            contact_org.c.id.label("contact_org_id"),
            contact_org.c.name.label("contact_org_name"),
        )
        .select_from(
            activities.outerjoin(contacts, activities.c.contact_id == contacts.c.id)
            .outerjoin(deals, activities.c.deal_id == deals.c.id)
            .outerjoin(deal_org, deals.c.organization_id == deal_org.c.id)
            .outerjoin(contact_org, contacts.c.organization_id == contact_org.c.id)
        )
    )


def _activity_entry(r) -> dict:
    today = clock.today()
    org = _ref(r.deal_org_id, r.deal_org_name) or _ref(r.contact_org_id, r.contact_org_name)
    return {
        "kind": "activity",
        "id": r.id,
        "at": r.occurred_at,
        "type": r.type,
        "description": r.description,
        "follow_up_date": r.follow_up_date,
        "follow_up_done": r.follow_up_done,
        "overdue": r.follow_up_date is not None and not r.follow_up_done and r.follow_up_date < today,
        "contact": _ref(r.contact_id, r.contact_name),
        "deal": _ref(r.deal_id, r.deal_name),
        "organization": org,
    }


def stage_change_text(from_stage: str, to_stage: str) -> str:
    return f"Moved from {stages.label(from_stage)} to {stages.label(to_stage)}"


def _stage_change_query():
    return select(
        stage_changes,
        deals.c.name.label("deal_name"),
        deals.c.organization_id.label("org_id"),
        organizations.c.name.label("org_name"),
    ).select_from(
        stage_changes.join(deals, stage_changes.c.deal_id == deals.c.id).outerjoin(
            organizations, deals.c.organization_id == organizations.c.id
        )
    )


def _stage_change_entry(r) -> dict:
    return {
        "kind": "stage_change",
        "id": r.id,
        "at": r.changed_at,
        "text": stage_change_text(r.from_stage, r.to_stage),
        "from_stage": r.from_stage,
        "to_stage": r.to_stage,
        "lost_reason": r.lost_reason,
        "contact": None,
        "deal": _ref(r.deal_id, r.deal_name),
        "organization": _ref(r.org_id, r.org_name),
    }


def _sorted(entries: list[dict]) -> list[dict]:
    return sorted(entries, key=lambda e: (e["at"], e["kind"] == "activity", e["id"]), reverse=True)


def recent(conn: Connection, limit: int) -> list[dict]:
    """The latest activities and stage changes, for the dashboard."""
    a = conn.execute(_activity_query().order_by(activities.c.occurred_at.desc(), activities.c.id.desc()).limit(limit)).all()
    s = conn.execute(_stage_change_query().order_by(stage_changes.c.changed_at.desc(), stage_changes.c.id.desc()).limit(limit)).all()
    return _sorted([_activity_entry(r) for r in a] + [_stage_change_entry(r) for r in s])[:limit]


def contact_timeline(conn: Connection, contact_id: int) -> list[dict]:
    get_or_404(conn, contacts, contact_id)
    rows = conn.execute(_activity_query().where(activities.c.contact_id == contact_id)).all()
    return _sorted([_activity_entry(r) for r in rows])


def deal_timeline(conn: Connection, deal_id: int) -> list[dict]:
    get_or_404(conn, deals, deal_id)
    a = conn.execute(_activity_query().where(activities.c.deal_id == deal_id)).all()
    s = conn.execute(_stage_change_query().where(stage_changes.c.deal_id == deal_id)).all()
    return _sorted([_activity_entry(r) for r in a] + [_stage_change_entry(r) for r in s])


def organization_timeline(conn: Connection, organization_id: int) -> list[dict]:
    get_or_404(conn, organizations, organization_id)
    a = conn.execute(
        _activity_query().where(
            or_(
                activities.c.contact_id.in_(select(contacts.c.id).where(contacts.c.organization_id == organization_id)),
                activities.c.deal_id.in_(select(deals.c.id).where(deals.c.organization_id == organization_id)),
            )
        )
    ).all()
    s = conn.execute(_stage_change_query().where(deals.c.organization_id == organization_id)).all()
    return _sorted([_activity_entry(r) for r in a] + [_stage_change_entry(r) for r in s])
