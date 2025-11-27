from __future__ import annotations

from typing import Any

from pydantic import BaseModel, EmailStr


class AuthenticatedUser(BaseModel):
    id: str
    email: EmailStr | None = None
    raw_app_metadata: dict | None = None
    raw_user_metadata: dict | None = None


class SignInRequest(BaseModel):
    email: EmailStr
    password: str


class SignUpRequest(BaseModel):
    email: EmailStr
    password: str
    metadata: dict[str, Any] | None = None


class AuthTokens(BaseModel):
    access_token: str
    refresh_token: str | None = None
    token_type: str = "bearer"
    expires_in: int | None = None


class AuthResponse(BaseModel):
    tokens: AuthTokens
    user: AuthenticatedUser
