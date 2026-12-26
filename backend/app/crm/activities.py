"""Activities: models, queries and routes."""

from datetime import date, datetime
from typing import Literal

from fastapi import APIRouter, Response
from pydantic import BaseModel, Field, ValidationInfo, field_validator
from sqlalchemy import Connection, delete, insert, select, update

from backend.app.core import clock
from backend.app.core.db import Conn
from backend.app.core.errors import FieldError
from backend.app.core.validators import Text
from backend.app.crm.records import get_or_404, require_exists
from backend.app.crm.tables import activities, contacts, deals

router = APIRouter(prefix="/activities", tags=["activities"])


class ActivityIn(BaseModel):
    type: Literal["note", "call", "email"]
    description: Text
    occurred_at: datetime
    contact_id: int | None = None
    deal_id: int | None = Field(default=None, validate_default=True)
    follow_up_date: date | None = None

    @field_validator("occurred_at")
    @classmethod
    def as_local_time(cls, value: datetime) -> datetime:
        """Times are stored as local wall-clock times; one sent with a zone is converted, not cut."""
        if value.tzinfo is None:
            return value
        try:
            return value.astimezone().replace(tzinfo=None)
        except (OverflowError, ValueError):  # the local time would fall outside years 1 to 9999
            raise ValueError("Enter a real date and time") from None

    @field_validator("deal_id")
    @classmethod
    def needs_a_link(cls, value, info: ValidationInfo):
        # contact_id is missing from info.data when it failed its own check: that error is enough.
        if value is None and "contact_id" in info.data and info.data["contact_id"] is None:
            raise ValueError("Choose a contact or a deal")
        return value


class FollowUpIn(BaseModel):
    done: bool


def get_activity(conn: Connection, activity_id: int) -> dict:
    get_or_404(conn, activities, activity_id)
    row = conn.execute(
        select(activities, contacts.c.name.label("contact_name"), deals.c.name.label("deal_name"))
        .select_from(
            activities.outerjoin(contacts, activities.c.contact_id == contacts.c.id).outerjoin(
                deals, activities.c.deal_id == deals.c.id
            )
        )
        .where(activities.c.id == activity_id)
    ).one()
    return dict(row._mapping)


def _check_links(conn: Connection, body: ActivityIn) -> None:
    require_exists(conn, contacts, body.contact_id, "contact_id")
    require_exists(conn, deals, body.deal_id, "deal_id")


@router.post("", status_code=201)
def create_activity(body: ActivityIn, conn: Conn) -> dict:
    _check_links(conn, body)
    now = clock.now()
    result = conn.execute(insert(activities).values(**body.model_dump(), follow_up_done=False, created_at=now, updated_at=now))
    return get_activity(conn, result.inserted_primary_key[0])


@router.get("/{activity_id}")
def read_activity(activity_id: int, conn: Conn) -> dict:
    return get_activity(conn, activity_id)


@router.put("/{activity_id}")
def update_activity(activity_id: int, body: ActivityIn, conn: Conn) -> dict:
    activity = get_or_404(conn, activities, activity_id)
    _check_links(conn, body)
    values = body.model_dump()
    if values["follow_up_date"] is None:
        values["follow_up_done"] = False
    elif values["follow_up_date"] != activity.follow_up_date:
        values["follow_up_done"] = False
    conn.execute(update(activities).where(activities.c.id == activity_id).values(**values, updated_at=clock.now()))
    return get_activity(conn, activity_id)


@router.patch("/{activity_id}/follow-up")
def set_follow_up(activity_id: int, body: FollowUpIn, conn: Conn) -> dict:
    activity = get_or_404(conn, activities, activity_id)
    if activity.follow_up_date is None:
        raise FieldError("done", "This activity has no follow-up")
    conn.execute(
        update(activities).where(activities.c.id == activity_id).values(follow_up_done=body.done, updated_at=clock.now())
    )
    return get_activity(conn, activity_id)


@router.delete("/{activity_id}", status_code=204)
def delete_activity(activity_id: int, conn: Conn) -> Response:
    get_or_404(conn, activities, activity_id)
    conn.execute(delete(activities).where(activities.c.id == activity_id))
    return Response(status_code=204)
