from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass(slots=True)
class GeometryObject:
    id: str
    type: str
    name: str
    transform: dict[str, Any] = field(default_factory=dict)
    params: dict[str, Any] = field(default_factory=dict)
    material: dict[str, Any] = field(default_factory=dict)
