from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class GeometryObjectPayload(BaseModel):
    id: str | None = None
    type: str = Field(min_length=1, max_length=60)
    name: str = Field(default="Объект", min_length=1, max_length=120)
    transform: dict[str, Any] = Field(default_factory=dict)
    params: dict[str, Any] = Field(default_factory=dict)
    material: dict[str, Any] = Field(default_factory=dict)
