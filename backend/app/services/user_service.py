from __future__ import annotations

from typing import Any

from fastapi import HTTPException, status

from ..database import read_users, write_users
from ..schemas.user import ProfileUpdatePayload
from ..utils.datetime import now_iso
from .auth_service import public_user, validate_unique_profile


def update_profile(payload: ProfileUpdatePayload, user: dict[str, Any]) -> dict[str, Any]:
    users = read_users()
    current = users.get(user["id"])
    if not current:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")

    validate_unique_profile(users, current["id"], payload.nickname, payload.email)

    if payload.nickname is not None:
        current["nickname"] = payload.nickname
    if payload.email is not None:
        current["email"] = payload.email
    current["updated_at"] = now_iso()

    users[current["id"]] = current
    write_users(users)
    return public_user(current)
