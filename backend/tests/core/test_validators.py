import json
from pathlib import Path

import pytest
from pydantic import BaseModel, ValidationError

from backend.app.core.validators import Email, OptPhone, OptWebsite

EXAMPLES = json.loads((Path(__file__).parents[3] / "test-data" / "validation-examples.json").read_text())


class Model(BaseModel):
    email: Email
    website: OptWebsite = None
    phone: OptPhone = None


@pytest.mark.parametrize("value", EXAMPLES["email"]["valid"])
def test_valid_email(value):
    assert Model(email=value).email == value


@pytest.mark.parametrize("value", EXAMPLES["email"]["invalid"])
def test_invalid_email(value):
    with pytest.raises(ValidationError):
        Model(email=value)


@pytest.mark.parametrize("value,expected", EXAMPLES["website"]["valid"].items())
def test_valid_website_gets_https(value, expected):
    assert Model(email="a@b.co", website=value).website == expected


@pytest.mark.parametrize("value", EXAMPLES["website"]["invalid"])
def test_invalid_website(value):
    with pytest.raises(ValidationError):
        Model(email="a@b.co", website=value)


@pytest.mark.parametrize("value", EXAMPLES["phone"]["valid"])
def test_valid_phone(value):
    assert Model(email="a@b.co", phone=value).phone == value


@pytest.mark.parametrize("value", EXAMPLES["phone"]["invalid"])
def test_invalid_phone(value):
    with pytest.raises(ValidationError):
        Model(email="a@b.co", phone=value)


def test_blank_optional_values_become_none():
    model = Model(email="a@b.co", website="  ", phone="")
    assert model.website is None and model.phone is None


def test_trim_removes_what_javascript_trim_removes_and_nothing_else():
    from backend.app.core.validators import trim

    assert trim("\ufeff\u00a0 acme \u3000\n") == "acme"
    assert trim("\x1cacme\x85") == "\x1cacme\x85"  # Python's strip() would remove these; JavaScript's trim() doesn't
