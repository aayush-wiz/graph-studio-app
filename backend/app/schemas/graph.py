from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class PlotlyFigure(BaseModel):
    data: list[dict[str, Any]] = Field(default_factory=list)
    layout: dict[str, Any] | None = None
    frames: list[dict[str, Any]] | None = None
    config: dict[str, Any] | None = None


class GraphBase(BaseModel):
    title: str
    description: str | None = None
    chart_type: str = Field(description="Chart type identifier, e.g. heatmap, scatter, bar")
    model: str = Field(description="OpenRouter model id used to generate this graph")
    prompt: str = Field(description="Prompt used to generate or modify the graph")
    payload: PlotlyFigure
    animation_config: dict[str, Any] | None = None


class GraphCreate(GraphBase):
    pass


class GraphUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    chart_type: str | None = None
    model: str | None = None
    prompt: str | None = None
    payload: PlotlyFigure | None = None
    animation_config: dict[str, Any] | None = None


class GraphResponse(GraphBase):
    id: str
    user_id: str
    created_at: datetime
    updated_at: datetime


class GraphListResponse(BaseModel):
    items: list[GraphResponse]


class GraphGenerationRequest(BaseModel):
    model: str = Field(description="OpenRouter model identifier")
    prompt: str = Field(description="User prompt describing the desired visualization")
    temperature: float | None = Field(default=0.2, ge=0.0, le=1.0)
    chart_type: str | None = Field(default=None, description="Preferred chart type if known")
    system_prompt: str | None = Field(default=None, description="Optional system prompt override")
    dataset_hints: dict[str, Any] | None = Field(default=None, description="Optional schema hints or sample data rows")
    history: list[dict[str, str]] | None = Field(
        default=None,
        description="Optional prior chat turns as a list of {role, content} messages",
    )
    stream_channel: str | None = Field(
        default=None,
        description="Optional streaming channel identifier used to push websocket updates",
    )
    client_request_id: str | None = Field(
        default=None,
        description="Client generated identifier so stream + HTTP responses can be correlated",
    )


class GraphGenerationResponse(BaseModel):
    model: str
    chart_type: str | None
    payload: PlotlyFigure | None = None
    summary: str | None = None
    raw_response: dict[str, Any] | None = None
    agent_stage: Literal["clarifying", "graph_generated"] = Field(
        default="graph_generated",
        description="Indicates whether the agent is still clarifying requirements or has produced a chart",
    )
    follow_up_question: str | None = Field(
        default=None,
        description="When agent_stage=clarifying this contains the question sent back to the user",
    )
    client_request_id: str | None = Field(
        default=None,
        description="Echoes the client generated request id for deduplication",
    )


class AnimationPreset(BaseModel):
    id: str
    name: str
    description: str
    category: str
    properties: dict[str, Any]


class AnimationPresetCreate(BaseModel):
    id: str | None = None
    name: str
    description: str
    category: str
    properties: dict[str, Any]


class AnimationPresetListResponse(BaseModel):
    items: list[AnimationPreset]
