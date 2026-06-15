from __future__ import annotations

import re


EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
NICKNAME_PATTERN = re.compile(r"^[A-Za-zА-Яа-яЁё0-9_.-]+$")


def normalize_nickname(value: str) -> str:
    cleaned = value.strip()
    if not NICKNAME_PATTERN.fullmatch(cleaned):
        raise ValueError("Никнейм может содержать буквы, цифры, точки, дефисы и подчеркивания")
    return cleaned


def normalize_email(value: str) -> str:
    cleaned = value.strip().lower()
    if not EMAIL_PATTERN.fullmatch(cleaned):
        raise ValueError("Введите корректный email")
    return cleaned
