from __future__ import annotations

import os
from pathlib import Path


APP_TITLE = "Vision API"
APP_DESCRIPTION = "FastAPI service for creating and saving 3D geometry drawings."
APP_VERSION = "0.2.0"

APP_DIR = Path(__file__).resolve().parent
BACKEND_DIR = APP_DIR.parent
PROJECT_ROOT = BACKEND_DIR.parent

STATIC_DIR = APP_DIR / "static"
DATA_DIR = BACKEND_DIR / "data"
SCENES_FILE = DATA_DIR / "scenes.json"
FOLDERS_FILE = DATA_DIR / "folders.json"
USERS_FILE = DATA_DIR / "users.json"
SESSIONS_FILE = DATA_DIR / "sessions.json"

DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
DATABASE_CONNECT_TIMEOUT = int(os.getenv("DATABASE_CONNECT_TIMEOUT", "5"))

PASSWORD_ITERATIONS = 180_000
CORS_ALLOW_ORIGINS = ["*"]
