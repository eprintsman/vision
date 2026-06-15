from __future__ import annotations

from ..schemas.geometry import GeometryObjectPayload


def normalize_geometry_object(payload: GeometryObjectPayload) -> dict[str, object]:
    return payload.model_dump(exclude_none=True)
