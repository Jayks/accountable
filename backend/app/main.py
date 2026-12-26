from fastapi import FastAPI

from backend.app.core import clock

app = FastAPI(title="Accountable")


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "now": clock.now().isoformat()}
