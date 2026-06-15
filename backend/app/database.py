from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .config import (
    DATABASE_CONNECT_TIMEOUT,
    DATABASE_URL,
    DATA_DIR,
    FOLDERS_FILE,
    SCENES_FILE,
    SESSIONS_FILE,
    USERS_FILE,
)

try:
    import psycopg
    from psycopg.rows import dict_row
    from psycopg.types.json import Jsonb
except ModuleNotFoundError:  # pragma: no cover - used only when DATABASE_URL is configured.
    psycopg = None
    dict_row = None
    Jsonb = None


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  nickname TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS folders (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_id TEXT REFERENCES folders(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  preview_data_url TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS projects_owner_updated_idx ON projects(owner_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS projects_owner_folder_idx ON projects(owner_id, folder_id);
CREATE INDEX IF NOT EXISTS folders_owner_parent_idx ON folders(owner_id, parent_id);

ALTER TABLE projects ADD COLUMN IF NOT EXISTS folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS preview_data_url TEXT;
"""

_schema_ready = False


def use_postgres() -> bool:
    return bool(DATABASE_URL)


def ensure_session_store() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not SESSIONS_FILE.exists():
        SESSIONS_FILE.write_text("{}", encoding="utf-8")


def postgres_connection():
    if psycopg is None or dict_row is None:
        raise RuntimeError(
            "DATABASE_URL is configured, but psycopg is not installed. "
            "Install backend dependencies or rebuild the Docker image."
        )
    return psycopg.connect(
        DATABASE_URL,
        connect_timeout=DATABASE_CONNECT_TIMEOUT,
        row_factory=dict_row,
    )


def ensure_postgres_schema() -> None:
    global _schema_ready
    if _schema_ready:
        return
    with postgres_connection() as connection:
        connection.execute(SCHEMA_SQL)
    _schema_ready = True


def ensure_file_store() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    for path in (SCENES_FILE, FOLDERS_FILE, USERS_FILE, SESSIONS_FILE):
        if not path.exists():
            path.write_text("{}", encoding="utf-8")


def ensure_store() -> None:
    ensure_session_store()
    if use_postgres():
        ensure_postgres_schema()
    else:
        ensure_file_store()


def read_json_file(path: Path) -> dict[str, Any]:
    ensure_file_store()
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        raw = {}
    return raw if isinstance(raw, dict) else {}


def write_json_file(path: Path, payload: dict[str, Any]) -> None:
    ensure_file_store()
    path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def serialize_timestamp(value: Any) -> str:
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return str(value or "")


def read_users() -> dict[str, dict[str, Any]]:
    if not use_postgres():
        return read_json_file(USERS_FILE)

    ensure_postgres_schema()
    with postgres_connection() as connection:
        rows = connection.execute(
            """
            SELECT id, nickname, email, password_hash, created_at, updated_at
            FROM users
            """
        ).fetchall()

    return {
        row["id"]: {
            "id": row["id"],
            "nickname": row["nickname"],
            "email": row["email"],
            "password_hash": row["password_hash"],
            "created_at": serialize_timestamp(row["created_at"]),
            "updated_at": serialize_timestamp(row["updated_at"]),
        }
        for row in rows
    }


def write_users(users: dict[str, dict[str, Any]]) -> None:
    if not use_postgres():
        write_json_file(USERS_FILE, users)
        return

    ensure_postgres_schema()
    user_ids = list(users)
    with postgres_connection() as connection:
        if user_ids:
            connection.execute("DELETE FROM users WHERE NOT (id = ANY(%s::text[]))", (user_ids,))
        else:
            connection.execute("DELETE FROM users")

        for user in users.values():
            connection.execute(
                """
                INSERT INTO users (id, nickname, email, password_hash, created_at, updated_at)
                VALUES (%s, %s, %s, %s, %s, %s)
                ON CONFLICT (id) DO UPDATE SET
                  nickname = EXCLUDED.nickname,
                  email = EXCLUDED.email,
                  password_hash = EXCLUDED.password_hash,
                  updated_at = EXCLUDED.updated_at
                """,
                (
                    user["id"],
                    user.get("nickname", ""),
                    user.get("email", ""),
                    user.get("password_hash", ""),
                    user.get("created_at"),
                    user.get("updated_at"),
                ),
            )


def project_config(scene: dict[str, Any]) -> dict[str, Any]:
    return {
        "objects": scene.get("objects", []),
        "camera": scene.get("camera", {}),
        "meta": scene.get("meta", {}),
    }


def scene_from_project(row: dict[str, Any]) -> dict[str, Any]:
    config = row.get("config") if isinstance(row.get("config"), dict) else {}
    return {
        "id": row["id"],
        "owner_id": row["owner_id"],
        "folder_id": row.get("folder_id"),
        "name": row["name"],
        "objects": config.get("objects", []),
        "camera": config.get("camera", {}),
        "meta": config.get("meta", {}),
        "preview_data_url": row.get("preview_data_url"),
        "created_at": serialize_timestamp(row["created_at"]),
        "updated_at": serialize_timestamp(row["updated_at"]),
    }


def read_scenes() -> dict[str, dict[str, Any]]:
    if not use_postgres():
        return read_json_file(SCENES_FILE)

    ensure_postgres_schema()
    with postgres_connection() as connection:
        rows = connection.execute(
            """
            SELECT id, owner_id, folder_id, name, config, preview_data_url, created_at, updated_at
            FROM projects
            """
        ).fetchall()
    return {row["id"]: scene_from_project(row) for row in rows}


def write_scenes(scenes: dict[str, dict[str, Any]]) -> None:
    if not use_postgres():
        write_json_file(SCENES_FILE, scenes)
        return

    ensure_postgres_schema()
    scene_ids = list(scenes)
    with postgres_connection() as connection:
        if scene_ids:
            connection.execute("DELETE FROM projects WHERE NOT (id = ANY(%s::text[]))", (scene_ids,))
        else:
            connection.execute("DELETE FROM projects")

        for scene in scenes.values():
            connection.execute(
                """
                INSERT INTO projects (
                  id, owner_id, folder_id, name, config, preview_data_url, created_at, updated_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (id) DO UPDATE SET
                  owner_id = EXCLUDED.owner_id,
                  folder_id = EXCLUDED.folder_id,
                  name = EXCLUDED.name,
                  config = EXCLUDED.config,
                  preview_data_url = EXCLUDED.preview_data_url,
                  updated_at = EXCLUDED.updated_at
                """,
                (
                    scene["id"],
                    scene.get("owner_id"),
                    scene.get("folder_id"),
                    scene.get("name", "Новая сцена"),
                    Jsonb(project_config(scene)),
                    scene.get("preview_data_url"),
                    scene.get("created_at"),
                    scene.get("updated_at"),
                ),
            )


def read_folders() -> dict[str, dict[str, Any]]:
    if not use_postgres():
        return read_json_file(FOLDERS_FILE)

    ensure_postgres_schema()
    with postgres_connection() as connection:
        rows = connection.execute(
            """
            SELECT id, owner_id, parent_id, name, created_at, updated_at
            FROM folders
            """
        ).fetchall()
    return {
        row["id"]: {
            "id": row["id"],
            "owner_id": row["owner_id"],
            "parent_id": row["parent_id"],
            "name": row["name"],
            "created_at": serialize_timestamp(row["created_at"]),
            "updated_at": serialize_timestamp(row["updated_at"]),
        }
        for row in rows
    }


def write_folders(folders: dict[str, dict[str, Any]]) -> None:
    if not use_postgres():
        write_json_file(FOLDERS_FILE, folders)
        return

    ensure_postgres_schema()
    folder_ids = list(folders)
    with postgres_connection() as connection:
        if folder_ids:
            connection.execute("DELETE FROM folders WHERE NOT (id = ANY(%s::text[]))", (folder_ids,))
        else:
            connection.execute("DELETE FROM folders")

        pending = dict(folders)
        while pending:
            progressed = False
            for folder_id, folder in list(pending.items()):
                parent_id = folder.get("parent_id")
                if parent_id and parent_id in pending:
                    continue
                connection.execute(
                    """
                    INSERT INTO folders (id, owner_id, parent_id, name, created_at, updated_at)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    ON CONFLICT (id) DO UPDATE SET
                      parent_id = EXCLUDED.parent_id,
                      name = EXCLUDED.name,
                      updated_at = EXCLUDED.updated_at
                    """,
                    (
                        folder_id,
                        folder.get("owner_id"),
                        parent_id,
                        folder.get("name", "Новая папка"),
                        folder.get("created_at"),
                        folder.get("updated_at"),
                    ),
                )
                del pending[folder_id]
                progressed = True
            if not progressed:
                raise ValueError("Folder hierarchy contains a cycle")


def read_sessions() -> dict[str, dict[str, Any]]:
    return read_json_file(SESSIONS_FILE)


def write_sessions(sessions: dict[str, dict[str, Any]]) -> None:
    write_json_file(SESSIONS_FILE, sessions)
