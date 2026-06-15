from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend.app import database
from backend.app.main import app


@pytest.fixture
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    data_dir = tmp_path / "data"
    monkeypatch.setattr(database, "DATABASE_URL", "")
    monkeypatch.setattr(database, "_schema_ready", False)
    monkeypatch.setattr(database, "DATA_DIR", data_dir)
    monkeypatch.setattr(database, "SCENES_FILE", data_dir / "scenes.json")
    monkeypatch.setattr(database, "FOLDERS_FILE", data_dir / "folders.json")
    monkeypatch.setattr(database, "USERS_FILE", data_dir / "users.json")
    monkeypatch.setattr(database, "SESSIONS_FILE", data_dir / "sessions.json")

    with TestClient(app) as test_client:
        yield test_client


def register_user(
    client: TestClient,
    nickname: str = "tester",
    email: str | None = None,
    password: str = "secret123",
) -> tuple[dict[str, Any], dict[str, str]]:
    email = email or f"{nickname}@example.test"
    response = client.post(
        "/api/auth/register",
        json={"nickname": nickname, "email": email, "password": password},
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    return payload, {"Authorization": f"Bearer {payload['token']}"}


def scene_payload(name: str = "Учебная сцена") -> dict[str, Any]:
    return {
        "name": name,
        "objects": [
            {
                "id": "point-a",
                "type": "point",
                "name": "Точка A",
                "transform": {
                    "position": {"x": 1, "y": 2, "z": 3},
                    "rotation": {"x": 0, "y": 0, "z": 0},
                },
                "params": {"radius": 0.1, "label": "A"},
                "material": {"color": "#d95d39", "opacity": 1, "visible": True},
            },
        ],
        "camera": {
            "position": {"x": 7, "y": 6, "z": 8},
            "target": {"x": 0, "y": 0.6, "z": 0},
        },
        "meta": {"version": 1},
    }
