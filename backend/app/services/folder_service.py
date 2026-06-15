from __future__ import annotations

from typing import Any
from uuid import uuid4

from fastapi import HTTPException

from ..database import read_folders, read_scenes, write_folders, write_scenes
from ..schemas.folder import FolderCreate, FolderUpdate
from ..utils.datetime import now_iso


def require_owned_folder(
    folders: dict[str, dict[str, Any]],
    folder_id: str,
    user: dict[str, Any],
) -> dict[str, Any]:
    folder = folders.get(folder_id)
    if not folder or folder.get("owner_id") != user["id"]:
        raise HTTPException(status_code=404, detail="Folder not found")
    return folder


def validate_parent(
    folders: dict[str, dict[str, Any]],
    parent_id: str | None,
    user: dict[str, Any],
) -> None:
    if parent_id is not None:
        require_owned_folder(folders, parent_id, user)


def list_folders(user: dict[str, Any]) -> list[dict[str, Any]]:
    return sorted(
        (
            folder
            for folder in read_folders().values()
            if folder.get("owner_id") == user["id"]
        ),
        key=lambda item: item.get("name", "").casefold(),
    )


def create_folder(payload: FolderCreate, user: dict[str, Any]) -> dict[str, Any]:
    folders = read_folders()
    validate_parent(folders, payload.parent_id, user)
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Folder name is required")
    timestamp = now_iso()
    folder = {
        "id": uuid4().hex,
        "owner_id": user["id"],
        "parent_id": payload.parent_id,
        "name": name,
        "created_at": timestamp,
        "updated_at": timestamp,
    }
    folders[folder["id"]] = folder
    write_folders(folders)
    return folder


def update_folder(
    folder_id: str,
    payload: FolderUpdate,
    user: dict[str, Any],
) -> dict[str, Any]:
    folders = read_folders()
    folder = require_owned_folder(folders, folder_id, user)
    if "parent_id" in payload.model_fields_set:
        parent_id = payload.parent_id
        if parent_id == folder_id:
            raise HTTPException(status_code=422, detail="Folder cannot contain itself")
        validate_parent(folders, parent_id, user)

        cursor = parent_id
        while cursor:
            if cursor == folder_id:
                raise HTTPException(status_code=422, detail="Folder hierarchy cannot contain a cycle")
            cursor = folders.get(cursor, {}).get("parent_id")
        folder["parent_id"] = parent_id

    if payload.name is not None:
        name = payload.name.strip()
        if not name:
            raise HTTPException(status_code=422, detail="Folder name is required")
        folder["name"] = name
    folder["updated_at"] = now_iso()
    write_folders(folders)
    return folder


def delete_folder(folder_id: str, user: dict[str, Any]) -> dict[str, str]:
    folders = read_folders()
    folder = require_owned_folder(folders, folder_id, user)
    parent_id = folder.get("parent_id")

    for child in folders.values():
        if child.get("parent_id") == folder_id:
            child["parent_id"] = parent_id
            child["updated_at"] = now_iso()

    scenes = read_scenes()
    for scene in scenes.values():
        if scene.get("owner_id") == user["id"] and scene.get("folder_id") == folder_id:
            scene["folder_id"] = parent_id

    del folders[folder_id]
    write_folders(folders)
    write_scenes(scenes)
    return {"status": "deleted"}
