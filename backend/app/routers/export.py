from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from ..schemas.scene import ScenePayload
from ..services.export_service import raw_scene_export_payload


router = APIRouter(prefix="/api", tags=["export"])


@router.post("/export")
def export_scene(payload: ScenePayload) -> dict[str, Any]:
    return raw_scene_export_payload(payload)
