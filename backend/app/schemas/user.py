from __future__ import annotations

from pydantic import BaseModel, Field, field_validator

from ..utils.validators import normalize_email, normalize_nickname


class PublicUser(BaseModel):
    id: str
    nickname: str
    email: str
    created_at: str


class ProfileUpdatePayload(BaseModel):
    nickname: str | None = Field(default=None, min_length=2, max_length=40)
    email: str | None = Field(default=None, min_length=3, max_length=254)

    @field_validator("nickname")
    @classmethod
    def validate_nickname(cls, value: str | None) -> str | None:
        return normalize_nickname(value) if value is not None else None

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str | None) -> str | None:
        return normalize_email(value) if value is not None else None
