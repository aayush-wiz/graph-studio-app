from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel


class SessionEvent(BaseModel):
    id: str
    user_id: str
    model: str
    operation: str
    prompt: str
    graph_id: str | None = None
    metadata: dict[str, Any] | None = None
    created_at: datetime


class SessionCreate(BaseModel):
    model: str
    operation: str
    prompt: str
    graph_id: str | None = None
    metadata: dict[str, Any] | None = None


class SessionListResponse(BaseModel):
    items: list[SessionEvent]
