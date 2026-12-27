"""Small lookups shared by the feature modules."""

from fastapi import HTTPException
from sqlalchemy import Connection, CursorResult, Table, select

from backend.app.core.errors import FieldError

# SQLite's INTEGER is 64-bit signed: an ID outside that range can't exist, and binding it would overflow.
MAX_ID = 2**63 - 1

SINGULAR = {"organizations": "Organization", "contacts": "Contact", "deals": "Deal", "activities": "Activity"}


def find(conn: Connection, table: Table, record_id: int):
    if not -MAX_ID - 1 <= record_id <= MAX_ID:
        return None
    return conn.execute(select(table).where(table.c.id == record_id)).first()


def get_or_404(conn: Connection, table: Table, record_id: int):
    row = find(conn, table, record_id)
    if row is None:
        raise HTTPException(status_code=404, detail=f"{SINGULAR[table.name]} not found")
    return row


def require_exists(conn: Connection, table: Table, record_id: int | None, field: str) -> None:
    """A link in a save must point at a record that exists."""
    if record_id is not None and find(conn, table, record_id) is None:
        raise FieldError(field, "That record no longer exists")


def inserted_id(result: CursorResult) -> int:
    """The id of the row a single-row insert just added."""
    key = result.inserted_primary_key
    # SQLAlchemy types this as optional, but a single-row insert always reports its key.
    assert key is not None, "the insert reported no primary key"
    return key[0]
