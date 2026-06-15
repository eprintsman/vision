from __future__ import annotations

import json

from fastapi.testclient import TestClient

from backend.app import database
from .conftest import register_user


def test_health_and_static_index(client: TestClient) -> None:
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json() == {"status": "ok"}

    index = client.get("/")
    assert index.status_code == 200
    assert "Vision" in index.text


def test_register_me_login_and_logout(client: TestClient) -> None:
    auth, headers = register_user(client, nickname="alice", email="alice@example.test")

    assert auth["user"]["nickname"] == "alice"
    assert auth["user"]["email"] == "alice@example.test"
    assert auth["token"]

    stored_users = json.loads(database.USERS_FILE.read_text(encoding="utf-8"))
    stored_user = next(iter(stored_users.values()))
    assert stored_user["password_hash"] != "secret123"
    assert stored_user["password_hash"].startswith("pbkdf2_sha256$")

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["nickname"] == "alice"

    login = client.post(
        "/api/auth/login",
        json={"identifier": "alice@example.test", "password": "secret123"},
    )
    assert login.status_code == 200
    assert login.json()["user"]["nickname"] == "alice"

    logout = client.post("/api/auth/logout", headers=headers)
    assert logout.status_code == 200
    assert logout.json() == {"status": "logged_out"}

    expired = client.get("/api/auth/me", headers=headers)
    assert expired.status_code == 401


def test_register_rejects_duplicates_and_invalid_payload(client: TestClient) -> None:
    register_user(client, nickname="duplicate", email="duplicate@example.test")

    same_nickname = client.post(
        "/api/auth/register",
        json={"nickname": "duplicate", "email": "other@example.test", "password": "secret123"},
    )
    assert same_nickname.status_code == 409

    same_email = client.post(
        "/api/auth/register",
        json={"nickname": "other", "email": "duplicate@example.test", "password": "secret123"},
    )
    assert same_email.status_code == 409

    invalid_email = client.post(
        "/api/auth/register",
        json={"nickname": "validname", "email": "not-an-email", "password": "secret123"},
    )
    assert invalid_email.status_code == 422

    short_password = client.post(
        "/api/auth/register",
        json={"nickname": "shortpass", "email": "short@example.test", "password": "123"},
    )
    assert short_password.status_code == 422


def test_profile_get_update_and_conflict(client: TestClient) -> None:
    _, first_headers = register_user(client, nickname="first", email="first@example.test")
    _, second_headers = register_user(client, nickname="second", email="second@example.test")

    profile = client.get("/api/profile", headers=first_headers)
    assert profile.status_code == 200
    assert profile.json()["nickname"] == "first"

    updated = client.put(
        "/api/profile",
        headers=first_headers,
        json={"nickname": "first_renamed", "email": "first-renamed@example.test"},
    )
    assert updated.status_code == 200
    assert updated.json()["nickname"] == "first_renamed"
    assert updated.json()["email"] == "first-renamed@example.test"

    nickname_conflict = client.put(
        "/api/profile",
        headers=second_headers,
        json={"nickname": "first_renamed"},
    )
    assert nickname_conflict.status_code == 409

    email_conflict = client.put(
        "/api/profile",
        headers=second_headers,
        json={"email": "first-renamed@example.test"},
    )
    assert email_conflict.status_code == 409
