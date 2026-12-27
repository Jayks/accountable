"""Contacts: models, queries and routes."""

from typing import Literal

from fastapi import APIRouter, Response
from pydantic import BaseModel
from sqlalchemy import Connection, func, insert, select, update

from backend.app.core import clock
from backend.app.core.db import Conn
from backend.app.core.validators import Email, Name, OptName, OptPhone
from backend.app.crm import deals as deals_module
from backend.app.crm import deleting, timelines
from backend.app.crm.records import get_or_404, inserted_id, require_exists
from backend.app.crm.tables import contacts, organizations

router = APIRouter(prefix="/contacts", tags=["contacts"])

Status = Literal["lead", "qualified", "customer"]


class ContactIn(BaseModel):
    """Full save: email and organization are required (R5.3), so a gap must be filled."""

    name: Name
    email: Email
    organization_id: int
    phone: OptPhone = None
    job_title: OptName = None
    status: Status = "lead"


def _select():
    return select(contacts, organizations.c.name.label("organization_name")).select_from(
        contacts.outerjoin(organizations, contacts.c.organization_id == organizations.c.id)
    )


def get_contact(conn: Connection, contact_id: int) -> dict:
    get_or_404(conn, contacts, contact_id)
    return dict(conn.execute(_select().where(contacts.c.id == contact_id)).one()._mapping)


def list_contacts(conn: Connection, organization_id: int | None = None) -> list[dict]:
    query = _select().order_by(func.lower(contacts.c.name), contacts.c.id)
    if organization_id is not None:
        query = query.where(contacts.c.organization_id == organization_id)
    return [dict(r._mapping) for r in conn.execute(query).all()]


@router.get("")
def read_contacts(conn: Conn) -> list[dict]:
    return list_contacts(conn)


@router.post("", status_code=201)
def create_contact(body: ContactIn, conn: Conn) -> dict:
    require_exists(conn, organizations, body.organization_id, "organization_id")
    now = clock.now()
    result = conn.execute(insert(contacts).values(**body.model_dump(), created_at=now, updated_at=now))
    return get_contact(conn, inserted_id(result))


@router.get("/{contact_id}")
def read_contact(contact_id: int, conn: Conn) -> dict:
    contact = get_contact(conn, contact_id)
    contact["deals"] = deals_module.list_deals(conn, contact_id=contact_id)
    return contact


@router.put("/{contact_id}")
def update_contact(contact_id: int, body: ContactIn, conn: Conn) -> dict:
    get_or_404(conn, contacts, contact_id)
    require_exists(conn, organizations, body.organization_id, "organization_id")
    conn.execute(
        update(contacts).where(contacts.c.id == contact_id).values(**body.model_dump(), updated_at=clock.now())
    )
    return get_contact(conn, contact_id)


@router.get("/{contact_id}/delete-preview")
def preview_delete(contact_id: int, conn: Conn) -> dict:
    return deleting.preview_contact(conn, contact_id)


@router.delete("/{contact_id}", status_code=204)
def delete_contact(contact_id: int, conn: Conn) -> Response:
    deleting.delete_contact(conn, contact_id)
    return Response(status_code=204)


@router.get("/{contact_id}/timeline")
def read_timeline(contact_id: int, conn: Conn) -> list[dict]:
    return timelines.contact_timeline(conn, contact_id)
