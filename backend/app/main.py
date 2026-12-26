"""Builds the app, includes each domain's router, and runs the startup checks."""

from contextlib import asynccontextmanager

from fastapi import FastAPI

from backend.app.core import clock, config, errors
from backend.app.core.db import make_engine, metadata
from backend.app.crm import router as crm_router
from backend.app.crm import seed, tables  # noqa: F401  tables registers the CRM tables on the metadata


@asynccontextmanager
async def lifespan(app: FastAPI):
    path = config.db_path()
    is_new = not path.exists()
    engine = make_engine(path)
    app.state.engine = engine
    with engine.begin() as conn:
        metadata.create_all(conn)
        if is_new:
            seed.load(conn)
    yield
    engine.dispose()


def create_app() -> FastAPI:
    app = FastAPI(title="Accountable", lifespan=lifespan)
    errors.install(app)

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok", "now": clock.now().isoformat()}

    app.include_router(crm_router, prefix="/api")
    return app


app = create_app()
