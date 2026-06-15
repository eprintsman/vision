from __future__ import annotations

from dataclasses import dataclass


@dataclass(slots=True)
class User:
    id: str
    nickname: str
    email: str
    password_hash: str
    created_at: str
    updated_at: str
