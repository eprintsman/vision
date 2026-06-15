from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class ScenePayload(BaseModel):
    name: str = Field(default="Новая сцена", min_length=1, max_length=120)
    folder_id: str | None = Field(default=None, max_length=64)
    preview_data_url: str | None = Field(default=None, max_length=2_000_000)
    objects: list[dict[str, Any]] = Field(default_factory=list)
    camera: dict[str, Any] = Field(default_factory=dict)
    meta: dict[str, Any] = Field(default_factory=dict)


class StoredScene(ScenePayload):
    id: str
    owner_id: str | None = None
    created_at: str
    updated_at: str


class SceneSummary(BaseModel):
    id: str
    name: str
    object_count: int
    folder_id: str | None = None
    preview_data_url: str | None = None
    updated_at: str | None = None
    created_at: str | None = None


class SceneMove(BaseModel):
    folder_id: str | None = None


class SceneRename(BaseModel):
    name: str = Field(min_length=1, max_length=120)
