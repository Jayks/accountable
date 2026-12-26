"""Deals: models, queries and routes, including the pipeline move (concern 18)."""

from datetime import date

from fastapi import APIRouter, Response
from pydantic import BaseModel, Field
from sqlalchemy import Connection, func, insert, select, update
from typing import Annotated

from backend.app.core import clock
from backend.app.core.db import Conn
from backend.app.core.validators import Name, OptText
from backend.app.crm import deleting, pipeline, stages, timelines
from backend.app.crm.records import get_or_404, require_exists
from backend.app.crm.tables import contacts, deals, organizations

router = APIRouter(prefix="/deals", tags=["deals"])

Value = Annotated[int, Field(ge=0, le=100_000_000)]
Probability = Annotated[int, Field(ge=0, le=100)]


class DealIn(BaseModel):
    """Full save: organization and main contact are required, so a gap must be filled."""

    name: Name
    organization_id: int
    contact_id: int
    stage: stages.StageKey = "new"
    value: Value
    probability: Probability | None = None  # the form decides (concern 19); default: the stage's usual
    close_date: date
    lost_reason: OptText = None


class MoveIn(BaseModel):
    """Quick change: only the stage and place are checked (concern 4)."""

    stage: stages.StageKey
    index: int = Field(ge=0)
    lost_reason: OptText = None


def _select():
    return select(
        deals,
        organizations.c.name.label("organization_name"),
        contacts.c.name.label("contact_name"),
    ).select_from(
        deals.outerjoin(organizations, deals.c.organization_id == organizations.c.id).outerjoin(
            contacts, deals.c.contact_id == contacts.c.id
        )
    )


def _decorate(row) -> dict:
    deal = dict(row._mapping)
    deal["expected_revenue"] = stages.expected(deal["value"], deal["probability"])
    deal["late"] = stages.is_open(deal["stage"]) and deal["close_date"] < clock.today()
    return deal


def get_deal(conn: Connection, deal_id: int) -> dict:
    get_or_404(conn, deals, deal_id)
    return _decorate(conn.execute(_select().where(deals.c.id == deal_id)).one())


def list_deals(conn: Connection, organization_id: int | None = None, contact_id: int | None = None) -> list[dict]:
    query = _select().order_by(deals.c.close_date, deals.c.id)
    if organization_id is not None:
        query = query.where(deals.c.organization_id == organization_id)
    if contact_id is not None:
        query = query.where(deals.c.contact_id == contact_id)
    return [_decorate(r) for r in conn.execute(query).all()]


@router.get("")
def read_deals(conn: Conn) -> list[dict]:
    return list_deals(conn)


def _check_links(conn: Connection, body: DealIn) -> None:
    require_exists(conn, organizations, body.organization_id, "organization_id")
    require_exists(conn, contacts, body.contact_id, "contact_id")


@router.post("", status_code=201)
def create_deal(body: DealIn, conn: Conn) -> dict:
    _check_links(conn, body)
    now = clock.now()
    values = body.model_dump()
    if values["probability"] is None:
        values["probability"] = stages.usual_probability(body.stage)
    if body.stage != "lost":
        values["lost_reason"] = None
    result = conn.execute(insert(deals).values(**values, position=-1, created_at=now, updated_at=now))
    deal_id = result.inserted_primary_key[0]
    pipeline.add_to_top(conn, deal_id, body.stage)
    return get_deal(conn, deal_id)


@router.get("/{deal_id}")
def read_deal(deal_id: int, conn: Conn) -> dict:
    return get_deal(conn, deal_id)


@router.put("/{deal_id}")
def update_deal(deal_id: int, body: DealIn, conn: Conn) -> dict:
    deal = get_or_404(conn, deals, deal_id)
    _check_links(conn, body)
    other = {
        "name": body.name,
        "organization_id": body.organization_id,
        "contact_id": body.contact_id,
        "value": body.value,
    }
    if body.stage != deal.stage:
        probability = body.probability if body.probability is not None else stages.usual_probability(body.stage)
        pipeline.change_stage(
            conn,
            deal,
            body.stage,
            probability=probability,
            close_date=body.close_date,
            lost_reason=body.lost_reason,
            other=other,
        )
    else:
        conn.execute(
            update(deals)
            .where(deals.c.id == deal_id)
            .values(
                **other,
                probability=body.probability if body.probability is not None else deal.probability,
                close_date=body.close_date,
                lost_reason=body.lost_reason if body.stage == "lost" else None,
                updated_at=clock.now(),
            )
        )
    return get_deal(conn, deal_id)


@router.post("/{deal_id}/move")
def move_deal(deal_id: int, body: MoveIn, conn: Conn) -> dict:
    deal = get_or_404(conn, deals, deal_id)
    if body.stage == deal.stage:
        pipeline.reposition(conn, deal_id, deal.stage, body.index)
    else:
        pipeline.change_stage(
            conn,
            deal,
            body.stage,
            probability=stages.usual_probability(body.stage),
            close_date=deal.close_date if stages.is_open(body.stage) else clock.today(),
            lost_reason=body.lost_reason,
            index=body.index,
        )
    return get_deal(conn, deal_id)


@router.get("/{deal_id}/delete-preview")
def preview_delete(deal_id: int, conn: Conn) -> dict:
    return deleting.preview_deal(conn, deal_id)


@router.delete("/{deal_id}", status_code=204)
def delete_deal(deal_id: int, conn: Conn) -> Response:
    deleting.delete_deal(conn, deal_id)
    return Response(status_code=204)


@router.get("/{deal_id}/timeline")
def read_timeline(deal_id: int, conn: Conn) -> list[dict]:
    return timelines.deal_timeline(conn, deal_id)
