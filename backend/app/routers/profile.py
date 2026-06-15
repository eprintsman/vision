from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends

from ..schemas.user import ProfileUpdatePayload, PublicUser
from ..services import auth_service, user_service


router = APIRouter(prefix="/api/profile", tags=["profile"])


@router.get("", response_model=PublicUser)
def get_profile(user: dict[str, Any] = Depends(auth_service.get_current_user)) -> dict[str, Any]:
    return auth_service.public_user(user)


@router.put("", response_model=PublicUser)
def update_profile(
    payload: ProfileUpdatePayload,
    user: dict[str, Any] = Depends(auth_service.get_current_user),
) -> dict[str, Any]:
    return user_service.update_profile(payload, user)
