"""Reusable Pydantic field types (R5.5). Mirrored in frontend/src/shared/validators.ts."""

import re
from typing import Annotated

from pydantic import AfterValidator, BeforeValidator, StringConstraints

# The whitespace JavaScript's trim() and \s use, written out so both sides trim and match exactly the
# same characters. Python's own strip() and \s differ: they take \x1c-\x1f and \x85 but not \ufeff.
WS = "\t\n\x0b\x0c\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"
_EDGE_WS = re.compile(f"^[{WS}]+|[{WS}]+$")

EMAIL_RE = re.compile(f"^[^@{WS}]+@[^@{WS}]+\\.[^@{WS}]+$")
WEBSITE_RE = re.compile(
    f"^(https?://)?([A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\\.)+[A-Za-z]{{2,}}(:[0-9]+)?([/?#][^{WS}]*)?$"
)
PHONE_RE = re.compile(r"^[0-9 +\-().]{7,20}$")
PHONE_MIN_DIGITS = 7

NAME_MAX = 120
TEXT_MAX = 5000


def trim(value: str) -> str:
    """Remove the whitespace JavaScript's trim() removes, and no other characters."""
    return _EDGE_WS.sub("", value)


def blank_to_none(value):
    if isinstance(value, str):
        value = trim(value)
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
    """7 to 20 characters of digits, spaces, + - ( ) and ., at least 7 of them digits (R5.5)."""
    if not PHONE_RE.match(value) or sum(c.isdigit() for c in value) < PHONE_MIN_DIGITS:
        raise ValueError("Enter a phone number with 7 to 20 digits, spaces or + - ( ) .")
    return value


def whole_number(low: int, high: int):
    """An int from low to high, with one message naming both ends (R5.4, R5.5)."""

    def check(value: int) -> int:
        if not low <= value <= high:
            raise ValueError(f"Enter a whole number from {low:,} to {high:,}")
        return value

    return Annotated[int, AfterValidator(check)]


def _max_length(limit: int):
    def check(value):
        if value is not None and len(value) > limit:
            raise ValueError(f"Keep it to {limit:,} characters or fewer")
        return value

    return check


def _strip(value):
    return trim(value) if isinstance(value, str) else value


# Required text. Empty or blank is "missing".
Name = Annotated[str, BeforeValidator(_strip), StringConstraints(min_length=1), AfterValidator(_max_length(NAME_MAX))]
Text = Annotated[str, BeforeValidator(_strip), StringConstraints(min_length=1), AfterValidator(_max_length(TEXT_MAX))]
Email = Annotated[
    str,
    BeforeValidator(_strip),
    StringConstraints(min_length=1),
    AfterValidator(_max_length(254)),
    AfterValidator(check_email),
]  # length first: the pattern is slow on long input

# Optional text. Blank becomes None.
OptName = Annotated[str | None, BeforeValidator(blank_to_none), AfterValidator(_max_length(NAME_MAX))]
OptText = Annotated[str | None, BeforeValidator(blank_to_none), AfterValidator(_max_length(TEXT_MAX))]
OptWebsite = Annotated[
    str | None,
    BeforeValidator(blank_to_none),
    AfterValidator(lambda v: v if v is None else check_website(v)),
    AfterValidator(_max_length(NAME_MAX * 2)),
]
OptPhone = Annotated[
    str | None, BeforeValidator(blank_to_none), AfterValidator(lambda v: v if v is None else check_phone(v))
]
