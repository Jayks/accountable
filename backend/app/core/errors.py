"""One 422 shape for every validation failure: a message per field (R5.4)."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class FieldError(Exception):
    """Raised by a route when a field is wrong for a reason only the database knows."""

    def __init__(self, field: str, message: str):
        self.field = field
        self.message = message


def friendly(error: dict) -> str:
    kind = error.get("type", "")
    ctx = error.get("ctx", {})
    if kind in ("missing", "string_too_short", "too_short"):
        return "This field is required"
    if kind in ("int_parsing", "int_from_float", "int_type"):
        return "Enter a whole number"
    if kind in ("greater_than_equal", "less_than_equal"):
        low, high = ctx.get("ge"), ctx.get("le")
        return f"Enter a whole number from {low:,} to {high:,}" if low is not None and high is not None else error["msg"]
    if kind in ("date_parsing", "date_from_datetime_parsing", "date_type"):
        return "Enter a date"
    if kind in ("datetime_parsing", "datetime_type"):
        return "Enter a date and time"
    if kind in ("literal_error", "enum"):
        return "Choose one of the options"
    if kind == "value_error":
        return str(ctx.get("error", error["msg"])).removeprefix("Value error, ")
    return error["msg"].removeprefix("Value error, ")


def install(app: FastAPI) -> None:
    @app.exception_handler(RequestValidationError)
    async def on_validation_error(_request: Request, exc: RequestValidationError):
        detail = [{"loc": list(e["loc"]), "msg": friendly(e), "type": e["type"]} for e in exc.errors()]
        return JSONResponse(status_code=422, content={"detail": detail})

    @app.exception_handler(FieldError)
    async def on_field_error(_request: Request, exc: FieldError):
        detail = [{"loc": ["body", exc.field], "msg": exc.message, "type": "value_error"}]
        return JSONResponse(status_code=422, content={"detail": detail})
