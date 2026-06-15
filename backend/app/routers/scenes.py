from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends

from ..schemas.scene import SceneMove, ScenePayload, SceneRename, SceneSummary, StoredScene
from ..services import auth_service, export_service, scene_service


router = APIRouter(prefix="/api/scenes", tags=["scenes"])


@router.get("", response_model=list[SceneSummary])
def list_scenes(user: dict[str, Any] = Depends(auth_service.get_current_user)) -> list[dict[str, Any]]:
    return scene_service.list_scene_summaries(user)


@router.post("", response_model=StoredScene)
def create_scene(
    payload: ScenePayload,
    user: dict[str, Any] = Depends(auth_service.get_current_user),
) -> dict[str, Any]:
    return scene_service.save_new_scene(payload, user)


@router.post("/import", response_model=StoredScene)
def import_scene(
    payload: ScenePayload,
    user: dict[str, Any] = Depends(auth_service.get_current_user),
) -> dict[str, Any]:
    return scene_service.import_scene(payload, user)


@router.get("/{scene_id}", response_model=StoredScene)
def get_scene(scene_id: str, user: dict[str, Any] = Depends(auth_service.get_current_user)) -> dict[str, Any]:
    return scene_service.get_scene(scene_id, user)


@router.put("/{scene_id}", response_model=StoredScene)
def update_scene(
    scene_id: str,
    payload: ScenePayload,
    user: dict[str, Any] = Depends(auth_service.get_current_user),
) -> dict[str, Any]:
    return scene_service.update_scene(scene_id, payload, user)


@router.delete("/{scene_id}")
def delete_scene(scene_id: str, user: dict[str, Any] = Depends(auth_service.get_current_user)) -> dict[str, str]:
    return scene_service.delete_scene(scene_id, user)


@router.patch("/{scene_id}/folder", response_model=StoredScene)
def move_scene(
    scene_id: str,
    payload: SceneMove,
    user: dict[str, Any] = Depends(auth_service.get_current_user),
) -> dict[str, Any]:
    return scene_service.move_scene(scene_id, payload, user)


@router.patch("/{scene_id}/name", response_model=StoredScene)
def rename_scene(
    scene_id: str,
    payload: SceneRename,
    user: dict[str, Any] = Depends(auth_service.get_current_user),
) -> dict[str, Any]:
    return scene_service.rename_scene(scene_id, payload, user)


@router.get("/{scene_id}/export")
def export_saved_scene(scene_id: str, user: dict[str, Any] = Depends(auth_service.get_current_user)) -> dict[str, Any]:
    scene = scene_service.get_scene(scene_id, user)
    return export_service.scene_export_payload(scene)
