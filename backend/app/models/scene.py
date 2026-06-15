from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass(slots=True)
class Scene:
    id: str
    owner_id: str
    name: str
    created_at: str
    updated_at: str
    folder_id: str | None = None
    preview_data_url: str | None = None
    objects: list[dict[str, Any]] = field(default_factory=list)
    camera: dict[str, Any] = field(default_factory=dict)
    meta: dict[str, Any] = field(default_factory=dict)
