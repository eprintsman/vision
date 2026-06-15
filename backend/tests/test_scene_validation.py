from __future__ import annotations

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from backend.app.services import scene_service
from .conftest import register_user, scene_payload


def test_scene_payload_rejects_blank_and_oversized_names(client: TestClient) -> None:
    _, headers = register_user(client, nickname="scene_validator")

    blank_name = scene_payload("")
    assert client.post("/api/scenes", headers=headers, json=blank_name).status_code == 422

    oversized_name = scene_payload("x" * 121)
    assert client.post("/api/scenes", headers=headers, json=oversized_name).status_code == 422


def test_scene_summaries_are_sorted_by_latest_update(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    times: Iterator[str] = iter(
        [
            "2026-05-20T10:00:00+00:00",
            "2026-05-20T11:00:00+00:00",
            "2026-05-20T12:00:00+00:00",
            "2026-05-20T13:00:00+00:00",
        ],
    )
    monkeypatch.setattr(scene_service, "now_iso", lambda: next(times))

    _, headers = register_user(client, nickname="sorted_scenes")

    first = client.post("/api/scenes", headers=headers, json=scene_payload("First"))
    assert first.status_code == 200, first.text

    second = client.post("/api/scenes", headers=headers, json=scene_payload("Second"))
    assert second.status_code == 200, second.text

    initial_list = client.get("/api/scenes", headers=headers)
    assert initial_list.status_code == 200
    assert [scene["name"] for scene in initial_list.json()] == ["Second", "First"]

    updated_first = scene_payload("First updated")
    update = client.put(f"/api/scenes/{first.json()['id']}", headers=headers, json=updated_first)
    assert update.status_code == 200

    updated_list = client.get("/api/scenes", headers=headers)
    assert updated_list.status_code == 200
    assert [scene["name"] for scene in updated_list.json()] == ["First updated", "Second"]


def test_missing_scene_operations_return_not_found(client: TestClient) -> None:
    _, headers = register_user(client, nickname="missing_scene")

    assert client.get("/api/scenes/not-found", headers=headers).status_code == 404
    assert client.put("/api/scenes/not-found", headers=headers, json=scene_payload()).status_code == 404
    assert client.delete("/api/scenes/not-found", headers=headers).status_code == 404
    assert client.get("/api/scenes/not-found/export", headers=headers).status_code == 404


def test_import_adds_metadata_without_mutating_source_export(client: TestClient) -> None:
    _, headers = register_user(client, nickname="import_meta")

    exported_payload = scene_payload("Imported later")
    exported_payload["meta"] = {"source": "manual"}

    imported = client.post("/api/scenes/import", headers=headers, json=exported_payload)
    assert imported.status_code == 200

    imported_scene = imported.json()
    assert imported_scene["meta"]["source"] == "manual"
    assert "imported_at" in imported_scene["meta"]
    assert "imported_at" not in exported_payload["meta"]
