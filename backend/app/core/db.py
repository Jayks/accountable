"""Engine, shared metadata and the per-request transaction.

SQLite, with SQLAlchemy's documented pysqlite recipe: the driver's own transaction
handling is switched off and every transaction starts with BEGIN IMMEDIATE. A reset,
a move and a delete are each atomic, and a second writer waits at BEGIN (where the
busy timeout applies) instead of failing part-way.
"""

from collections.abc import Iterator
from pathlib import Path
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import Connection, MetaData, create_engine, event
from sqlalchemy.engine import Engine

metadata = MetaData()

BUSY_TIMEOUT_SECONDS = 5


def _lower(value):
    return value.lower() if isinstance(value, str) else value


def make_engine(path: Path | str) -> Engine:
    engine = create_engine(f"sqlite:///{path}", connect_args={"timeout": BUSY_TIMEOUT_SECONDS})

    @event.listens_for(engine, "connect")
    def on_connect(dbapi_connection, _record):
        dbapi_connection.isolation_level = None  # we begin transactions ourselves
        dbapi_connection.execute("PRAGMA foreign_keys=ON")
        dbapi_connection.execute(f"PRAGMA busy_timeout={BUSY_TIMEOUT_SECONDS * 1000}")
        dbapi_connection.execute("PRAGMA journal_mode=WAL")
        # SQLite's own lower() leaves non-ASCII letters alone; search needs "École" to match "éco".
        dbapi_connection.create_function("unicode_lower", 1, _lower, deterministic=True)

    @event.listens_for(engine, "begin")
    def on_begin(conn):
        conn.exec_driver_sql("BEGIN IMMEDIATE")

    return engine


def connection(request: Request) -> Iterator[Connection]:
    """One transaction per request: committed on success, rolled back on any error."""
    with request.app.state.engine.begin() as conn:
        yield conn


# scope="function": the transaction ends when the route returns, before the response is sent.
Conn = Annotated[Connection, Depends(connection, scope="function")]
