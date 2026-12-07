from typing import Literal

from fastapi import APIRouter, Request

from ..schemas import DeletionPreview
from ..services import deletion_previews as service
from .common import errors, tx

router = APIRouter(tags=["deletion_previews"])


@router.get(
    "/deletion_previews/{record_type}/{record_id}",
    response_model=DeletionPreview,
    summary="Preview a delete",
    description=(
        "Counts of what deleting the record would remove, from the same queries the delete uses, or why it "
        "would be refused. For a contact it also counts the activities that stay on deals (D2)."
    ),
    responses=errors("validation_failed", "not_found"),
)
def get_deletion_preview(request: Request, record_type: Literal["organization", "contact", "deal"], record_id: str):
    with tx(request) as conn:
        return service.preview(conn, record_type, record_id)
