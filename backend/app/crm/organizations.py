"""Organizations: models, queries and routes."""

from fastapi import APIRouter, Response
from pydantic import BaseModel
from sqlalchemy import Connection, func, insert, select, update

from backend.app.core import clock
from backend.app.core.db import Conn
from backend.app.core.validators import Name, OptName, OptText, OptWebsite
from backend.app.crm import contacts as contacts_module
from backend.app.crm import deals as deals_module
from backend.app.crm import deleting, stages, timelines
from backend.app.crm.records import get_or_404
from backend.app.crm.tables import contacts, deals, organizations

router = APIRouter(prefix="/organizations", tags=["organizations"])


class OrganizationIn(BaseModel):
    name: Name
    website: OptWebsite = None
    industry: OptName = None
    notes: OptText = None


def _with_counts():
    contact_count = (
        select(func.count()).where(contacts.c.organization_id == organizations.c.id).scalar_subquery()
    )
    open_deals = (
        select(func.count())
        .where(deals.c.organization_id == organizations.c.id, deals.c.stage.in_(stages.OPEN_KEYS))
        .scalar_subquery()
    )
    open_value = (
        select(func.coalesce(func.sum(deals.c.value), 0))
        .where(deals.c.organization_id == organizations.c.id, deals.c.stage.in_(stages.OPEN_KEYS))
        .scalar_subquery()
    )
    return select(
        organizations,
        contact_count.label("contact_count"),
        open_deals.label("open_deal_count"),
        open_value.label("open_value"),
    )


def get_organization(conn: Connection, organization_id: int) -> dict:
    get_or_404(conn, organizations, organization_id)
    row = conn.execute(_with_counts().where(organizations.c.id == organization_id)).one()
    return dict(row._mapping)


@router.get("")
def list_organizations(conn: Conn) -> list[dict]:
    rows = conn.execute(_with_counts().order_by(func.lower(organizations.c.name))).all()
    return [dict(r._mapping) for r in rows]


@router.post("", status_code=201)
def create_organization(body: OrganizationIn, conn: Conn) -> dict:
    now = clock.now()
    result = conn.execute(insert(organizations).values(**body.model_dump(), created_at=now, updated_at=now))
    return get_organization(conn, result.inserted_primary_key[0])


@router.get("/{organization_id}")
def read_organization(organization_id: int, conn: Conn) -> dict:
    org = get_organization(conn, organization_id)
    org_deals = deals_module.list_deals(conn, organization_id=organization_id)
    open_deals = [d for d in org_deals if stages.is_open(d["stage"])]
    org["contacts"] = contacts_module.list_contacts(conn, organization_id=organization_id)
    org["deals"] = org_deals
    org["open_expected"] = sum(d["value"] * d["probability"] for d in open_deals) // 100
    return org


@router.put("/{organization_id}")
def update_organization(organization_id: int, body: OrganizationIn, conn: Conn) -> dict:
    get_or_404(conn, organizations, organization_id)
    conn.execute(
        update(organizations).where(organizations.c.id == organization_id).values(**body.model_dump(), updated_at=clock.now())
    )
    return get_organization(conn, organization_id)


@router.get("/{organization_id}/delete-preview")
def preview_delete(organization_id: int, conn: Conn) -> dict:
    return deleting.preview_organization(conn, organization_id)


@router.delete("/{organization_id}", status_code=204)
def delete_organization(organization_id: int, conn: Conn) -> Response:
    deleting.delete_organization(conn, organization_id)
    return Response(status_code=204)


@router.get("/{organization_id}/timeline")
def read_timeline(organization_id: int, conn: Conn) -> list[dict]:
    return timelines.organization_timeline(conn, organization_id)
