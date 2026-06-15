from __future__ import annotations

from dataclasses import dataclass


@dataclass(slots=True)
class Folder:
    id: str
    owner_id: str
    name: str
    created_at: str
    updated_at: str
    parent_id: str | None = None
