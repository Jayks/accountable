"""Global search: organization, contact and deal names, up to 5 per kind (R8)."""

from fastapi import APIRouter
from sqlalchemy import func, select

from backend.app.core.db import Conn
from backend.app.crm.tables import contacts, deals, organizations

router = APIRouter(tags=["search"])

LIMIT = 5


def _like(column, q: str):
    # unicode_lower is Python's str.lower (registered in core/db.py): SQLite's lower() only folds ASCII.
    escaped = q.lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return func.unicode_lower(column).like(f"%{escaped}%", escape="\\")


@router.get("/search")
def search(conn: Conn, q: str = "") -> dict:
    q = q.strip()
    if not q:
        return {"organizations": [], "contacts": [], "deals": []}
    orgs = conn.execute(
        select(organizations.c.id, organizations.c.name, organizations.c.industry)
        .where(_like(organizations.c.name, q))
        .order_by(func.unicode_lower(organizations.c.name))
        .limit(LIMIT)
    ).all()
    people = conn.execute(
        select(contacts.c.id, contacts.c.name, organizations.c.name.label("organization_name"))
        .select_from(contacts.outerjoin(organizations, contacts.c.organization_id == organizations.c.id))
        .where(_like(contacts.c.name, q))
        .order_by(func.unicode_lower(contacts.c.name))
        .limit(LIMIT)
    ).all()
    found_deals = conn.execute(
        select(deals.c.id, deals.c.name, deals.c.stage, deals.c.value, organizations.c.name.label("organization_name"))
        .select_from(deals.outerjoin(organizations, deals.c.organization_id == organizations.c.id))
        .where(_like(deals.c.name, q))
        .order_by(func.unicode_lower(deals.c.name))
        .limit(LIMIT)
    ).all()
    return {
        "organizations": [dict(r._mapping) for r in orgs],
        "contacts": [dict(r._mapping) for r in people],
        "deals": [dict(r._mapping) for r in found_deals],
    }
