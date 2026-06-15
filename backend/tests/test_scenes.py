from __future__ import annotations

from fastapi.testclient import TestClient

from .conftest import register_user, scene_payload


def test_scene_endpoints_require_authorization(client: TestClient) -> None:
    assert client.get("/api/scenes").status_code == 401
    assert client.post("/api/scenes", json=scene_payload()).status_code == 401
    assert client.get("/api/profile").status_code == 401


def test_scene_crud_lifecycle(client: TestClient) -> None:
    _, headers = register_user(client, nickname="scene_owner")

    created = client.post("/api/scenes", headers=headers, json=scene_payload())
    assert created.status_code == 200, created.text
    created_scene = created.json()
    scene_id = created_scene["id"]
    assert created_scene["owner_id"]
    assert created_scene["name"] == "Учебная сцена"

    scenes = client.get("/api/scenes", headers=headers)
    assert scenes.status_code == 200
    assert scenes.json()[0]["id"] == scene_id
    assert scenes.json()[0]["object_count"] == 1

    loaded = client.get(f"/api/scenes/{scene_id}", headers=headers)
    assert loaded.status_code == 200
    assert loaded.json()["objects"][0]["name"] == "Точка A"

    updated_payload = scene_payload("Обновленная сцена")
    updated_payload["objects"] = []
    updated = client.put(f"/api/scenes/{scene_id}", headers=headers, json=updated_payload)
    assert updated.status_code == 200
    assert updated.json()["name"] == "Обновленная сцена"
    assert updated.json()["objects"] == []

    exported = client.get(f"/api/scenes/{scene_id}/export", headers=headers)
    assert exported.status_code == 200
    exported_payload = exported.json()
    assert exported_payload["name"] == "Обновленная сцена"
    assert exported_payload["meta"]["source_scene_id"] == scene_id
    assert "exported_at" in exported_payload["meta"]

    deleted = client.delete(f"/api/scenes/{scene_id}", headers=headers)
    assert deleted.status_code == 200
    assert deleted.json() == {"status": "deleted"}

    missing = client.get(f"/api/scenes/{scene_id}", headers=headers)
    assert missing.status_code == 404


def test_scene_ownership_is_enforced(client: TestClient) -> None:
    _, owner_headers = register_user(client, nickname="owner")
    _, stranger_headers = register_user(client, nickname="stranger")

    created = client.post("/api/scenes", headers=owner_headers, json=scene_payload("Private"))
    assert created.status_code == 200
    scene_id = created.json()["id"]

    assert client.get(f"/api/scenes/{scene_id}", headers=stranger_headers).status_code == 404
    assert client.get(f"/api/scenes/{scene_id}/export", headers=stranger_headers).status_code == 404
    assert client.delete(f"/api/scenes/{scene_id}", headers=stranger_headers).status_code == 404

    stranger_list = client.get("/api/scenes", headers=stranger_headers)
    assert stranger_list.status_code == 200
    assert stranger_list.json() == []


def test_scene_import_and_compat_export(client: TestClient) -> None:
    _, headers = register_user(client, nickname="importer")

    created = client.post("/api/scenes", headers=headers, json=scene_payload("For export"))
    assert created.status_code == 200
    scene_id = created.json()["id"]

    exported = client.get(f"/api/scenes/{scene_id}/export", headers=headers)
    assert exported.status_code == 200

    imported = client.post("/api/scenes/import", headers=headers, json=exported.json())
    assert imported.status_code == 200
    imported_scene = imported.json()
    assert imported_scene["id"] != scene_id
    assert imported_scene["name"] == "For export"
    assert "imported_at" in imported_scene["meta"]

    scenes = client.get("/api/scenes", headers=headers)
    assert scenes.status_code == 200
    assert len(scenes.json()) == 2

    raw_export = client.post("/api/export", json=scene_payload("Unsaved"))
    assert raw_export.status_code == 200
    assert raw_export.json()["name"] == "Unsaved"
    assert "exported_at" in raw_export.json()["meta"]
