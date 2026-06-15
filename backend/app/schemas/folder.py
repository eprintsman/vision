from __future__ import annotations

from pydantic import BaseModel, Field


class FolderCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    parent_id: str | None = None


class FolderUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    parent_id: str | None = None


class StoredFolder(BaseModel):
    id: str
    owner_id: str
    parent_id: str | None = None
    name: str
    created_at: str
    updated_at: str
