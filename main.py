from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field


BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
DATA_DIR = BASE_DIR / "data"
SCENES_FILE = DATA_DIR / "scenes.json"


class ScenePayload(BaseModel):
    name: str = Field(default="Новая сцена", min_length=1, max_length=120)
    objects: list[dict[str, Any]] = Field(default_factory=list)
    camera: dict[str, Any] = Field(default_factory=dict)
    meta: dict[str, Any] = Field(default_factory=dict)


class StoredScene(ScenePayload):
    id: str
    created_at: str
    updated_at: str


app = FastAPI(
    title="Stereometry 3D Service",
    description="FastAPI service for building 3D stereometry drawings.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def ensure_store() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not SCENES_FILE.exists():
        SCENES_FILE.write_text("{}", encoding="utf-8")


def read_scenes() -> dict[str, dict[str, Any]]:
    ensure_store()
    try:
        raw = json.loads(SCENES_FILE.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        raw = {}
    if not isinstance(raw, dict):
        return {}
    return raw


def write_scenes(scenes: dict[str, dict[str, Any]]) -> None:
    ensure_store()
    SCENES_FILE.write_text(
        json.dumps(scenes, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/scenes")
def list_scenes() -> list[dict[str, Any]]:
    scenes = read_scenes()
    summaries = []
    for scene in scenes.values():
        objects = scene.get("objects", [])
        summaries.append(
            {
                "id": scene["id"],
                "name": scene.get("name", "Без названия"),
                "object_count": len(objects) if isinstance(objects, list) else 0,
                "updated_at": scene.get("updated_at"),
                "created_at": scene.get("created_at"),
            }
        )
    return sorted(summaries, key=lambda item: item.get("updated_at") or "", reverse=True)


@app.post("/api/scenes", response_model=StoredScene)
def create_scene(payload: ScenePayload) -> dict[str, Any]:
    scenes = read_scenes()
    scene_id = uuid4().hex
    timestamp = now_iso()
    scene = {
        "id": scene_id,
        "created_at": timestamp,
        "updated_at": timestamp,
        **payload.model_dump(),
    }
    scenes[scene_id] = scene
    write_scenes(scenes)
    return scene


@app.get("/api/scenes/{scene_id}", response_model=StoredScene)
def get_scene(scene_id: str) -> dict[str, Any]:
    scenes = read_scenes()
    if scene_id not in scenes:
        raise HTTPException(status_code=404, detail="Scene not found")
    return scenes[scene_id]


@app.put("/api/scenes/{scene_id}", response_model=StoredScene)
def update_scene(scene_id: str, payload: ScenePayload) -> dict[str, Any]:
    scenes = read_scenes()
    if scene_id not in scenes:
        raise HTTPException(status_code=404, detail="Scene not found")

    previous = scenes[scene_id]
    scene = {
        "id": scene_id,
        "created_at": previous.get("created_at", now_iso()),
        "updated_at": now_iso(),
        **payload.model_dump(),
    }
    scenes[scene_id] = scene
    write_scenes(scenes)
    return scene


@app.delete("/api/scenes/{scene_id}")
def delete_scene(scene_id: str) -> dict[str, str]:
    scenes = read_scenes()
    if scene_id not in scenes:
        raise HTTPException(status_code=404, detail="Scene not found")
    del scenes[scene_id]
    write_scenes(scenes)
    return {"status": "deleted"}


@app.post("/api/export")
def export_scene(payload: ScenePayload) -> dict[str, Any]:
    return {
        "name": payload.name,
        "objects": payload.objects,
        "camera": payload.camera,
        "meta": {**payload.meta, "exported_at": now_iso()},
    }


@app.get("/")
def index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
