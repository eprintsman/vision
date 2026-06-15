from __future__ import annotations

from typing import Any
from uuid import uuid4

from fastapi import HTTPException

from ..database import read_folders, read_scenes, write_scenes
from ..schemas.scene import SceneMove, ScenePayload, SceneRename
from ..utils.datetime import now_iso
from ..utils.geometry_utils import object_count


def require_owned_scene(
    scenes: dict[str, dict[str, Any]],
    scene_id: str,
    user: dict[str, Any],
) -> dict[str, Any]:
    scene = scenes.get(scene_id)
    if not scene or scene.get("owner_id") != user["id"]:
        raise HTTPException(status_code=404, detail="Scene not found")
    return scene


def list_scene_summaries(user: dict[str, Any]) -> list[dict[str, Any]]:
    summaries = []
    for scene in read_scenes().values():
        if scene.get("owner_id") != user["id"]:
            continue
        summaries.append(
            {
                "id": scene["id"],
                "name": scene.get("name", "Без названия"),
                "object_count": object_count(scene.get("objects", [])),
                "folder_id": scene.get("folder_id"),
                "preview_data_url": scene.get("preview_data_url"),
                "updated_at": scene.get("updated_at"),
                "created_at": scene.get("created_at"),
            }
        )
    return sorted(summaries, key=lambda item: item.get("updated_at") or "", reverse=True)


def save_new_scene(payload: ScenePayload, user: dict[str, Any]) -> dict[str, Any]:
    validate_folder(payload.folder_id, user)
    scenes = read_scenes()
    scene_id = uuid4().hex
    timestamp = now_iso()
    scene = {
        "id": scene_id,
        "owner_id": user["id"],
        "created_at": timestamp,
        "updated_at": timestamp,
        **payload.model_dump(),
    }
    scenes[scene_id] = scene
    write_scenes(scenes)
    return scene


def import_scene(payload: ScenePayload, user: dict[str, Any]) -> dict[str, Any]:
    imported = payload.model_copy(
        update={
            "folder_id": None,
            "meta": {
                **payload.meta,
                "imported_at": now_iso(),
            },
        },
    )
    return save_new_scene(imported, user)


def get_scene(scene_id: str, user: dict[str, Any]) -> dict[str, Any]:
    return require_owned_scene(read_scenes(), scene_id, user)


def update_scene(scene_id: str, payload: ScenePayload, user: dict[str, Any]) -> dict[str, Any]:
    validate_folder(payload.folder_id, user)
    scenes = read_scenes()
    previous = require_owned_scene(scenes, scene_id, user)
    scene = {
        "id": scene_id,
        "owner_id": user["id"],
        "created_at": previous.get("created_at", now_iso()),
        "updated_at": now_iso(),
        **payload.model_dump(),
    }
    if scene.get("preview_data_url") is None:
        scene["preview_data_url"] = previous.get("preview_data_url")
    scenes[scene_id] = scene
    write_scenes(scenes)
    return scene


def validate_folder(folder_id: str | None, user: dict[str, Any]) -> None:
    if folder_id is None:
        return
    folder = read_folders().get(folder_id)
    if not folder or folder.get("owner_id") != user["id"]:
        raise HTTPException(status_code=404, detail="Folder not found")


def move_scene(
    scene_id: str,
    payload: SceneMove,
    user: dict[str, Any],
) -> dict[str, Any]:
    validate_folder(payload.folder_id, user)
    scenes = read_scenes()
    scene = require_owned_scene(scenes, scene_id, user)
    scene["folder_id"] = payload.folder_id
    scene["updated_at"] = now_iso()
    scenes[scene_id] = scene
    write_scenes(scenes)
    return scene


def rename_scene(
    scene_id: str,
    payload: SceneRename,
    user: dict[str, Any],
) -> dict[str, Any]:
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Scene name is required")
    scenes = read_scenes()
    scene = require_owned_scene(scenes, scene_id, user)
    scene["name"] = name
    scene["updated_at"] = now_iso()
    scenes[scene_id] = scene
    write_scenes(scenes)
    return scene


def delete_scene(scene_id: str, user: dict[str, Any]) -> dict[str, str]:
    scenes = read_scenes()
    require_owned_scene(scenes, scene_id, user)
    del scenes[scene_id]
    write_scenes(scenes)
    return {"status": "deleted"}
