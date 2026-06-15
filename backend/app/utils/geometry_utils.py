from __future__ import annotations

from typing import Any


def object_count(objects: Any) -> int:
    return len(objects) if isinstance(objects, list) else 0
