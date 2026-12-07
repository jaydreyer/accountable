"""The single source of the deal stages (S1). The frontend reads these from /stages."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Stage:
    id: str
    label: str
    default_probability: int
    is_open: bool


STAGES: tuple[Stage, ...] = (
    Stage("new", "New", 10, True),
    Stage("qualified", "Qualified", 25, True),
    Stage("proposal", "Proposal", 50, True),
    Stage("negotiation", "Negotiation", 75, True),
    Stage("won", "Won", 100, False),
    Stage("lost", "Lost", 0, False),
)

STAGE_IDS = tuple(s.id for s in STAGES)
OPEN_STAGES = tuple(s.id for s in STAGES if s.is_open)
CLOSED_STAGES = tuple(s.id for s in STAGES if not s.is_open)
BY_ID = {s.id: s for s in STAGES}
ORDER = {s.id: i for i, s in enumerate(STAGES)}


def label(stage_id: str) -> str:
    return BY_ID[stage_id].label


def default_probability(stage_id: str) -> int:
    return BY_ID[stage_id].default_probability


def is_open(stage_id: str) -> bool:
    return BY_ID[stage_id].is_open
