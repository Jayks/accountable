"""Small lookups shared by the feature modules."""

from fastapi import HTTPException
from sqlalchemy import Connection, Table, select

from backend.app.core.errors import FieldError


def find(conn: Connection, table: Table, record_id: int):
    return conn.execute(select(table).where(table.c.id == record_id)).first()


def get_or_404(conn: Connection, table: Table, record_id: int):
    row = find(conn, table, record_id)
    if row is None:
        raise HTTPException(status_code=404, detail=f"{table.name.rstrip('s').capitalize()} not found")
    return row


def require_exists(conn: Connection, table: Table, record_id: int | None, field: str) -> None:
    """A link in a save must point at a record that exists."""
    if record_id is not None and find(conn, table, record_id) is None:
        raise FieldError(field, "That record no longer exists")
