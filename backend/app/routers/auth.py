from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Request

from ..schemas.auth import AuthResponse, LoginPayload, RegisterPayload
from ..schemas.user import PublicUser
from ..services import auth_service


router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=AuthResponse)
def register(payload: RegisterPayload) -> dict[str, Any]:
    return auth_service.register_user(payload)


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginPayload) -> dict[str, Any]:
    return auth_service.login_user(payload)


@router.post("/logout")
def logout(request: Request) -> dict[str, str]:
    return auth_service.logout_user(request)


@router.get("/me", response_model=PublicUser)
def me(user: dict[str, Any] = Depends(auth_service.get_current_user)) -> dict[str, Any]:
    return auth_service.public_user(user)
