from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class AttachmentInfo(BaseModel):
    name: str = Field(description="Original file name")
    content_type: str | None = Field(default=None, description="Detected MIME type")
    size: int = Field(description="File size in bytes")
    url: str = Field(description="Server URL to access the uploaded file")
    metadata: dict[str, Any] | None = Field(default=None, description="Optional extra metadata, e.g. delimiter")


class AttachmentUploadResponse(BaseModel):
    attachment: AttachmentInfo
    dataset_hints: dict[str, Any] | None = None


class AttachmentListResponse(BaseModel):
    items: list[AttachmentInfo]


class AttachmentPreviewResponse(BaseModel):
    name: str
    url: str
    delimiter: str | None = None
    columns: list[str] = Field(default_factory=list)
    column_count: int = 0
    row_count: int = 0
    sample_rows: list[dict[str, Any]] = Field(default_factory=list)