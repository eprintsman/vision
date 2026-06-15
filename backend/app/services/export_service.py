from __future__ import annotations

from typing import Any

from ..schemas.scene import ScenePayload
from ..utils.datetime import now_iso


def scene_export_payload(scene: dict[str, Any]) -> dict[str, Any]:
    return {
        "name": scene.get("name", "Новая сцена"),
        "objects": scene.get("objects", []),
        "camera": scene.get("camera", {}),
        "meta": {
            **(scene.get("meta") or {}),
            "source_scene_id": scene.get("id"),
            "exported_at": now_iso(),
        },
    }


def raw_scene_export_payload(payload: ScenePayload) -> dict[str, Any]:
    return {
        "name": payload.name,
        "objects": payload.objects,
        "camera": payload.camera,
        "meta": {**payload.meta, "exported_at": now_iso()},
    }
