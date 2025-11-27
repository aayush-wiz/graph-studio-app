from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class ModelInfo(BaseModel):
    id: str = Field(description="OpenRouter model identifier")
    name: str | None = None
    provider: str | None = None
    description: str | None = None
    context_length: int | None = Field(default=None, alias="context_length")
    pricing: dict[str, Any] | None = None
    modifiers: list[str] | None = None
    architecture: dict[str, Any] | None = None


class ModelListResponse(BaseModel):
    items: list[ModelInfo]
