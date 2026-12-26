"""Stage constants: key, label, usual probability, open or closed, order."""

from dataclasses import dataclass
from typing import Literal


@dataclass(frozen=True)
class Stage:
    key: str
    label: str
    probability: int
    is_open: bool


STAGES = [
    Stage("new", "New", 10, True),
    Stage("qualified", "Qualified", 25, True),
    Stage("proposal", "Proposal", 50, True),
    Stage("negotiation", "Negotiation", 75, True),
    Stage("won", "Won", 100, False),
    Stage("lost", "Lost", 0, False),
]
BY_KEY = {s.key: s for s in STAGES}
OPEN_KEYS = [s.key for s in STAGES if s.is_open]
CLOSED_KEYS = [s.key for s in STAGES if not s.is_open]

StageKey = Literal["new", "qualified", "proposal", "negotiation", "won", "lost"]

CLOSED_VISIBLE_DAYS = 90


def label(key: str) -> str:
    return BY_KEY[key].label


def usual_probability(key: str) -> int:
    return BY_KEY[key].probability


def is_open(key: str) -> bool:
    return BY_KEY[key].is_open


def expected(value: int, probability: int) -> int:
    """Expected revenue, rounded to whole dollars (half up)."""
    return (value * probability + 50) // 100
