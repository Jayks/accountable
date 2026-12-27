"""Builds the app, includes each domain's router, and runs the startup checks."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from starlette.middleware.trustedhost import TrustedHostMiddleware

from backend.app.core import clock, config, errors
from backend.app.core.db import make_engine
from backend.app.crm import router as crm_router
from backend.app.crm import seed, tables

LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]", "testserver"]  # testserver: FastAPI's TestClient


@asynccontextmanager
async def lifespan(app: FastAPI):
    path = config.db_path()
    is_new = not path.exists()
    engine = make_engine(path)
    app.state.engine = engine
    try:
        with engine.begin() as conn:
            # Through tables, whose import registers the CRM tables on the shared metadata.
            tables.metadata.create_all(conn)
            if is_new:
                seed.load(conn)
    except Exception:
        # Don't leave behind a file that later starts would take for a database already seeded (R1.2).
        engine.dispose()
        if is_new:
            for leftover in (path, path.with_name(path.name + "-wal"), path.with_name(path.name + "-shm")):
                leftover.unlink(missing_ok=True)
        raise
    yield
    engine.dispose()


def create_app() -> FastAPI:
    app = FastAPI(title="Accountable", lifespan=lifespan)
    # Only answer requests addressed to this machine, so a DNS-rebinding page can't reach the API.
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=LOCAL_HOSTS)
    errors.install(app)

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok", "now": clock.now().isoformat()}

    app.include_router(crm_router, prefix="/api")
    return app


app = create_app()
