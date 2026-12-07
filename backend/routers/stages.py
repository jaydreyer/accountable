from fastapi import APIRouter

from ..schemas import StageList
from ..stages import STAGES
from .common import errors

router = APIRouter(tags=["stages"])


@router.get(
    "/stages",
    response_model=StageList,
    summary="List the deal stages",
    description="The stages in order, with each one's label, usual probability of close and whether it's open (S1).",
    responses=errors(validation=False),
)
def list_stages():
    return {
        "data": [
            {"id": s.id, "label": s.label, "default_probability": s.default_probability, "is_open": s.is_open}
            for s in STAGES
        ]
    }
