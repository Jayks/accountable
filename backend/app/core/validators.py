"""Reusable Pydantic field types (R5.5). Mirrored in frontend/src/shared/validators.ts."""

import re
from typing import Annotated

from pydantic import AfterValidator, BeforeValidator, StringConstraints

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
WEBSITE_RE = re.compile(r"^(https?://)?([A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}(:\d+)?([/?#]\S*)?$")
PHONE_RE = re.compile(r"^[0-9 +\-().]{7,20}$")

NAME_MAX = 120
TEXT_MAX = 5000


def blank_to_none(value):
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


def check_email(value: str) -> str:
    if not EMAIL_RE.match(value):
        raise ValueError("Enter an email address")
    return value


def check_website(value: str) -> str:
    if not WEBSITE_RE.match(value):
        raise ValueError("Enter a website such as acme.com")
    return value if re.match(r"^https?://", value) else f"https://{value}"


def check_phone(value: str) -> str:
    if not PHONE_RE.match(value):
        raise ValueError("Enter a phone number with 7 to 20 digits, spaces or + - ( ) .")
    return value


def _max_length(limit: int):
    def check(value):
        if value is not None and len(value) > limit:
            raise ValueError(f"Keep it to {limit:,} characters or fewer")
        return value

    return check


def _strip(value):
    return value.strip() if isinstance(value, str) else value


# Required text. Empty or blank is "missing".
Name = Annotated[str, BeforeValidator(_strip), StringConstraints(min_length=1), AfterValidator(_max_length(NAME_MAX))]
Text = Annotated[str, BeforeValidator(_strip), StringConstraints(min_length=1), AfterValidator(_max_length(TEXT_MAX))]
Email = Annotated[str, BeforeValidator(_strip), StringConstraints(min_length=1), AfterValidator(check_email), AfterValidator(_max_length(254))]

# Optional text. Blank becomes None.
OptName = Annotated[str | None, BeforeValidator(blank_to_none), AfterValidator(_max_length(NAME_MAX))]
OptText = Annotated[str | None, BeforeValidator(blank_to_none), AfterValidator(_max_length(TEXT_MAX))]
OptWebsite = Annotated[str | None, BeforeValidator(blank_to_none), AfterValidator(lambda v: v if v is None else check_website(v)), AfterValidator(_max_length(NAME_MAX * 2))]
OptPhone = Annotated[str | None, BeforeValidator(blank_to_none), AfterValidator(lambda v: v if v is None else check_phone(v))]
