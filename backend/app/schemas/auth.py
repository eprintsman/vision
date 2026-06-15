from __future__ import annotations

from pydantic import BaseModel, Field, field_validator

from ..utils.validators import normalize_email, normalize_nickname
from .user import PublicUser


class RegisterPayload(BaseModel):
    nickname: str = Field(min_length=2, max_length=40)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=6, max_length=128)

    @field_validator("nickname")
    @classmethod
    def validate_nickname(cls, value: str) -> str:
        return normalize_nickname(value)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        return normalize_email(value)


class LoginPayload(BaseModel):
    identifier: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("identifier")
    @classmethod
    def validate_identifier(cls, value: str) -> str:
        return value.strip()


class AuthResponse(BaseModel):
    token: str
    user: PublicUser
