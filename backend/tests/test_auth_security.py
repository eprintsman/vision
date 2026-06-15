from __future__ import annotations

import json

from fastapi.testclient import TestClient

from backend.app import database
from .conftest import register_user


def test_registration_normalizes_profile_and_duplicates_are_case_insensitive(client: TestClient) -> None:
    response = client.post(
        "/api/auth/register",
        json={
            "nickname": "  Mixed.Name  ",
            "email": "  USER@Example.TEST  ",
            "password": "secret123",
        },
    )
    assert response.status_code == 200, response.text
    user = response.json()["user"]
    assert user["nickname"] == "Mixed.Name"
    assert user["email"] == "user@example.test"

    by_email = client.post(
        "/api/auth/login",
        json={"identifier": "  USER@EXAMPLE.TEST  ", "password": "secret123"},
    )
    assert by_email.status_code == 200
    assert by_email.json()["user"]["id"] == user["id"]

    by_nickname = client.post(
        "/api/auth/login",
        json={"identifier": "mixed.name", "password": "secret123"},
    )
    assert by_nickname.status_code == 200
    assert by_nickname.json()["user"]["id"] == user["id"]

    duplicate_nickname = client.post(
        "/api/auth/register",
        json={"nickname": "mixed.name", "email": "fresh@example.test", "password": "secret123"},
    )
    assert duplicate_nickname.status_code == 409

    duplicate_email = client.post(
        "/api/auth/register",
        json={"nickname": "fresh", "email": "USER@example.TEST", "password": "secret123"},
    )
    assert duplicate_email.status_code == 409


def test_login_rejects_wrong_credentials_without_creating_session(client: TestClient) -> None:
    register_user(client, nickname="login_user", email="login@example.test")
    initial_sessions = json.loads(database.SESSIONS_FILE.read_text(encoding="utf-8"))

    wrong_password = client.post(
        "/api/auth/login",
        json={"identifier": "login_user", "password": "wrong-secret"},
    )
    assert wrong_password.status_code == 401

    unknown_user = client.post(
        "/api/auth/login",
        json={"identifier": "missing@example.test", "password": "secret123"},
    )
    assert unknown_user.status_code == 401

    stored_sessions = json.loads(database.SESSIONS_FILE.read_text(encoding="utf-8"))
    assert stored_sessions == initial_sessions


def test_logout_invalidates_only_presented_session(client: TestClient) -> None:
    _, register_headers = register_user(client, nickname="multi_session", email="multi@example.test")

    login = client.post(
        "/api/auth/login",
        json={"identifier": "multi_session", "password": "secret123"},
    )
    assert login.status_code == 200
    login_headers = {"Authorization": f"Bearer {login.json()['token']}"}

    logout = client.post("/api/auth/logout", headers=register_headers)
    assert logout.status_code == 200

    assert client.get("/api/auth/me", headers=register_headers).status_code == 401

    active_session = client.get("/api/auth/me", headers=login_headers)
    assert active_session.status_code == 200
    assert active_session.json()["nickname"] == "multi_session"


def test_authenticated_routes_reject_missing_malformed_and_unknown_tokens(client: TestClient) -> None:
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Token abc"}).status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer unknown"}).status_code == 401
    assert client.post("/api/auth/logout").status_code == 401


def test_profile_partial_update_preserves_existing_fields(client: TestClient) -> None:
    _, headers = register_user(client, nickname="profile_user", email="profile@example.test")

    nickname_only = client.put(
        "/api/profile",
        headers=headers,
        json={"nickname": "renamed_user"},
    )
    assert nickname_only.status_code == 200
    assert nickname_only.json()["nickname"] == "renamed_user"
    assert nickname_only.json()["email"] == "profile@example.test"

    email_only = client.put(
        "/api/profile",
        headers=headers,
        json={"email": "  RENAMED@Example.TEST  "},
    )
    assert email_only.status_code == 200
    assert email_only.json()["nickname"] == "renamed_user"
    assert email_only.json()["email"] == "renamed@example.test"
