from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class CanvasPosition(BaseModel):
    x: float
    y: float


class CanvasSize(BaseModel):
    width: float
    height: float


class CanvasTemplateNode(BaseModel):
    id: str
    title: str
    chart_type: str | None = None
    summary: str | None = None
    model: str | None = None
    prompt: str | None = None
    position: CanvasPosition
    size: CanvasSize | None = None
    metadata: dict[str, Any] | None = None

    model_config = ConfigDict(alias_generator=None, populate_by_name=True)


class ProjectCanvasState(BaseModel):
    positions: dict[str, CanvasPosition] | None = None
    sizes: dict[str, CanvasSize] | None = None
    templates: list[CanvasTemplateNode] | None = None
    draft: dict[str, Any] | None = None
    selected_graph_id: str | None = Field(default=None, alias="selectedGraphId")
    selected_model: str | None = Field(default=None, alias="selectedModel")

    model_config = ConfigDict(populate_by_name=True, extra="allow")


class ProjectBase(BaseModel):
    name: str
    description: str | None = None
    cover_graph_id: str | None = None
    canvas: ProjectCanvasState | None = None
    metadata: dict[str, Any] | None = None


class ProjectCreate(ProjectBase):
    pass


class ProjectUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    cover_graph_id: str | None = None
    canvas: ProjectCanvasState | None = None
    metadata: dict[str, Any] | None = None


class ProjectResponse(ProjectBase):
    id: str
    user_id: str
    created_at: datetime
    updated_at: datetime


class ProjectSnapshotCreate(BaseModel):
    event_type: str = Field(description="Short identifier describing the change, e.g. node_added")
    payload: dict[str, Any] = Field(description="Arbitrary JSON payload for the event")


class ChatSessionBase(BaseModel):
    title: str
    metadata: dict[str, Any] | None = None


class ChatSessionCreate(ChatSessionBase):
    pass


class ChatSessionUpdate(BaseModel):
    title: str | None = None
    metadata: dict[str, Any] | None = None


class ChatSessionResponse(ChatSessionBase):
    id: str
    project_id: str
    user_id: str
    created_at: datetime
    updated_at: datetime


class ChatSessionListResponse(BaseModel):
    items: list[ChatSessionResponse]


class ChatMessageBase(BaseModel):
    role: str = Field(pattern="^(user|assistant|system)$")
    content: str
    attachments: list[dict[str, Any]] | None = None
    metadata: dict[str, Any] | None = None


class ChatMessageCreate(ChatMessageBase):
    pass


class ChatMessageResponse(ChatMessageBase):
    id: str
    session_id: str
    user_id: str | None = None
    created_at: datetime


class ChatMessageListResponse(BaseModel):
    items: list[ChatMessageResponse]

