from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends

from ..schemas.folder import FolderCreate, FolderUpdate, StoredFolder
from ..services import auth_service, folder_service


router = APIRouter(prefix="/api/folders", tags=["folders"])


@router.get("", response_model=list[StoredFolder])
def list_folders(
    user: dict[str, Any] = Depends(auth_service.get_current_user),
) -> list[dict[str, Any]]:
    return folder_service.list_folders(user)


@router.post("", response_model=StoredFolder)
def create_folder(
    payload: FolderCreate,
    user: dict[str, Any] = Depends(auth_service.get_current_user),
) -> dict[str, Any]:
    return folder_service.create_folder(payload, user)


@router.put("/{folder_id}", response_model=StoredFolder)
def update_folder(
    folder_id: str,
    payload: FolderUpdate,
    user: dict[str, Any] = Depends(auth_service.get_current_user),
) -> dict[str, Any]:
    return folder_service.update_folder(folder_id, payload, user)


@router.delete("/{folder_id}")
def delete_folder(
    folder_id: str,
    user: dict[str, Any] = Depends(auth_service.get_current_user),
) -> dict[str, str]:
    return folder_service.delete_folder(folder_id, user)
