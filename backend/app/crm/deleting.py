"""Delete previews and deletes across record types, in one transaction (R9).

Deleting never removes another record, except the deal's own stage changes and the
activities left linked to nothing.
"""

from sqlalchemy import Connection, delete, func, select, update

from backend.app.core import clock
from backend.app.crm import pipeline
from backend.app.crm.records import get_or_404
from backend.app.crm.tables import activities, contacts, deals, organizations, stage_changes


def _count(conn: Connection, query) -> int:
    return conn.execute(query).scalar_one()


def preview_organization(conn: Connection, organization_id: int) -> dict:
    org = get_or_404(conn, organizations, organization_id)
    return {
        "name": org.name,
        "contacts": _count(conn, select(func.count()).where(contacts.c.organization_id == organization_id)),
        "deals": _count(conn, select(func.count()).where(deals.c.organization_id == organization_id)),
        "activities": 0,
    }


def preview_contact(conn: Connection, contact_id: int) -> dict:
    contact = get_or_404(conn, contacts, contact_id)
    return {
        "name": contact.name,
        "deals": _count(conn, select(func.count()).where(deals.c.contact_id == contact_id)),
        "activities": _count(
            conn, select(func.count()).where(activities.c.contact_id == contact_id, activities.c.deal_id.is_(None))
        ),
    }


def preview_deal(conn: Connection, deal_id: int) -> dict:
    deal = get_or_404(conn, deals, deal_id)
    return {
        "name": deal.name,
        "activities": _count(
            conn, select(func.count()).where(activities.c.deal_id == deal_id, activities.c.contact_id.is_(None))
        ),
    }


def delete_organization(conn: Connection, organization_id: int) -> None:
    get_or_404(conn, organizations, organization_id)
    now = clock.now()
    conn.execute(
        update(contacts)
        .where(contacts.c.organization_id == organization_id)
        .values(organization_id=None, updated_at=now)
    )
    conn.execute(
        update(deals).where(deals.c.organization_id == organization_id).values(organization_id=None, updated_at=now)
    )
    conn.execute(delete(organizations).where(organizations.c.id == organization_id))


def delete_contact(conn: Connection, contact_id: int) -> None:
    get_or_404(conn, contacts, contact_id)
    now = clock.now()
    conn.execute(delete(activities).where(activities.c.contact_id == contact_id, activities.c.deal_id.is_(None)))
    conn.execute(
        update(activities).where(activities.c.contact_id == contact_id).values(contact_id=None, updated_at=now)
    )
    conn.execute(update(deals).where(deals.c.contact_id == contact_id).values(contact_id=None, updated_at=now))
    conn.execute(delete(contacts).where(contacts.c.id == contact_id))


def delete_deal(conn: Connection, deal_id: int) -> None:
    deal = get_or_404(conn, deals, deal_id)
    now = clock.now()
    conn.execute(delete(activities).where(activities.c.deal_id == deal_id, activities.c.contact_id.is_(None)))
    conn.execute(update(activities).where(activities.c.deal_id == deal_id).values(deal_id=None, updated_at=now))
    conn.execute(delete(stage_changes).where(stage_changes.c.deal_id == deal_id))
    conn.execute(delete(deals).where(deals.c.id == deal_id))
    pipeline.renumber(conn, deal.stage)
