from __future__ import annotations

from typing import Any
from uuid import uuid4

from fastapi import HTTPException, Request, status

from ..database import read_sessions, read_users, write_sessions, write_users
from ..schemas.auth import LoginPayload, RegisterPayload
from ..utils.datetime import now_iso
from ..utils.security import create_session_token, extract_bearer_token, hash_password, verify_password


def public_user(user: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": user["id"],
        "nickname": user.get("nickname", ""),
        "email": user.get("email", ""),
        "created_at": user.get("created_at", ""),
    }


def find_user_by_identifier(users: dict[str, dict[str, Any]], identifier: str) -> dict[str, Any] | None:
    nickname = identifier.casefold()
    email = identifier.lower()
    for user in users.values():
        if user.get("nickname", "").casefold() == nickname:
            return user
        if user.get("email", "").lower() == email:
            return user
    return None


def validate_unique_profile(
    users: dict[str, dict[str, Any]],
    user_id: str,
    nickname: str | None = None,
    email: str | None = None,
) -> None:
    for existing_id, existing_user in users.items():
        if existing_id == user_id:
            continue
        if nickname is not None and existing_user.get("nickname", "").casefold() == nickname.casefold():
            raise HTTPException(status_code=409, detail="Никнейм уже занят")
        if email is not None and existing_user.get("email", "").lower() == email:
            raise HTTPException(status_code=409, detail="Email уже используется")


def create_session(user_id: str) -> str:
    sessions = read_sessions()
    token = create_session_token()
    sessions[token] = {
        "user_id": user_id,
        "created_at": now_iso(),
    }
    write_sessions(sessions)
    return token


def register_user(payload: RegisterPayload) -> dict[str, Any]:
    users = read_users()
    validate_unique_profile(users, "", payload.nickname, payload.email)

    timestamp = now_iso()
    user_id = uuid4().hex
    user = {
        "id": user_id,
        "nickname": payload.nickname,
        "email": payload.email,
        "password_hash": hash_password(payload.password),
        "created_at": timestamp,
        "updated_at": timestamp,
    }
    users[user_id] = user
    write_users(users)

    return {
        "token": create_session(user_id),
        "user": public_user(user),
    }


def login_user(payload: LoginPayload) -> dict[str, Any]:
    user = find_user_by_identifier(read_users(), payload.identifier)
    if not user or not verify_password(payload.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Неверный никнейм, email или пароль")

    return {
        "token": create_session(user["id"]),
        "user": public_user(user),
    }


def get_current_user(request: Request) -> dict[str, Any]:
    token = extract_bearer_token(request)
    session_data = read_sessions().get(token)
    if not session_data:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired",
        )

    user = read_users().get(session_data.get("user_id"))
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )
    return user


def logout_user(request: Request) -> dict[str, str]:
    token = extract_bearer_token(request)
    sessions = read_sessions()
    sessions.pop(token, None)
    write_sessions(sessions)
    return {"status": "logged_out"}
