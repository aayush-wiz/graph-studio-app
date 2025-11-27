from __future__ import annotations

from typing import Any
from datetime import datetime, timezone
import uuid

from app.schemas.project import (
    ChatMessageCreate,
    ChatMessageResponse,
    ChatSessionCreate,
    ChatSessionResponse,
    ChatSessionUpdate,
    ProjectResponse,
    ProjectUpdate,
)
from app.services.supabase_client import get_supabase_client
from app.utils.concurrency import run_blocking


class ProjectRepositoryError(RuntimeError):
    pass


class ProjectNotFoundError(ProjectRepositoryError):
    pass


class ChatSessionNotFoundError(ProjectRepositoryError):
    pass


class ProjectRepository:
    def __init__(self) -> None:
        self._client = get_supabase_client()

    async def get_or_create_project(self, user_id: str) -> ProjectResponse:
        response = await run_blocking(
            lambda: self._client.table("graph_projects")
            .select("*")
            .eq("user_id", user_id)
            .order("updated_at", desc=True)
            .limit(1)
            .execute()
        )
        rows = response.data or []
        if rows:
            return ProjectResponse.model_validate(self._normalize_project(rows[0]))

        default_payload: dict[str, Any] = {
            "user_id": user_id,
            "name": "Untitled Project",
            "canvas": {},
        }
        insert_response = await run_blocking(
            lambda: self._client.table("graph_projects").insert(default_payload).execute()
        )
        created_rows = insert_response.data or []
        if not created_rows:
            raise ProjectRepositoryError("Failed to create default project")
        return ProjectResponse.model_validate(self._normalize_project(created_rows[0]))

    async def update_project(self, user_id: str, project_id: str, payload: ProjectUpdate) -> ProjectResponse:
        changes = payload.model_dump(mode="json", exclude_unset=True, exclude_none=True)
        if not changes:
            project = await self._get_project(user_id, project_id)
            return project

        response = await run_blocking(
            lambda: self._client.table("graph_projects").update(changes).eq("user_id", user_id).eq("id", project_id).execute()
        )
        rows = response.data or []
        if not rows:
            raise ProjectNotFoundError(f"Project {project_id} not found")
        return ProjectResponse.model_validate(self._normalize_project(rows[0]))

    async def create_snapshot(self, user_id: str, project_id: str, event_type: str, payload: dict[str, Any]) -> None:
        await self._ensure_project_owner(user_id, project_id)
        record = {
            "id": str(uuid.uuid4()),
            "project_id": project_id,
            "user_id": user_id,
            "event_type": event_type,
            "payload": payload,
        }
        await run_blocking(lambda: self._client.table("graph_project_snapshots").insert(record).execute())

    async def list_chat_sessions(self, user_id: str, project_id: str) -> list[ChatSessionResponse]:
        await self._ensure_project_owner(user_id, project_id)
        response = await run_blocking(
            lambda: self._client.table("graph_chat_sessions")
            .select("*")
            .eq("project_id", project_id)
            .order("updated_at", desc=True)
            .execute()
        )
        rows = response.data or []
        return [ChatSessionResponse.model_validate(row) for row in rows]

    async def create_chat_session(self, user_id: str, project_id: str, payload: ChatSessionCreate) -> ChatSessionResponse:
        await self._ensure_project_owner(user_id, project_id)
        record = {
            **payload.model_dump(mode="json"),
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "project_id": project_id,
        }
        response = await run_blocking(
            lambda: self._client.table("graph_chat_sessions").insert(record).execute()
        )
        rows = response.data or []
        if not rows:
            raise ProjectRepositoryError("Failed to create chat session")
        return ChatSessionResponse.model_validate(rows[0])

    async def update_chat_session(self, user_id: str, session_id: str, payload: ChatSessionUpdate) -> ChatSessionResponse:
        await self._ensure_session_owner(user_id, session_id)
        changes = payload.model_dump(mode="json", exclude_unset=True, exclude_none=True)
        if not changes:
            return await self._get_chat_session(user_id, session_id)

        response = await run_blocking(
            lambda: self._client.table("graph_chat_sessions").update(changes).eq("id", session_id).eq("user_id", user_id).execute()
        )
        rows = response.data or []
        if not rows:
            raise ChatSessionNotFoundError(f"Chat session {session_id} not found")
        return ChatSessionResponse.model_validate(rows[0])

    async def list_chat_messages(self, user_id: str, session_id: str, limit: int | None = None) -> list[ChatMessageResponse]:
        await self._ensure_session_owner(user_id, session_id)
        query = self._client.table("graph_chat_messages").select("*").eq("session_id", session_id).order("created_at")
        if limit:
            query = query.limit(limit)
        response = await run_blocking(lambda: query.execute())
        rows = response.data or []
        return [ChatMessageResponse.model_validate(row) for row in rows]

    async def create_chat_message(self, user_id: str, session_id: str, payload: ChatMessageCreate) -> ChatMessageResponse:
        session = await self._ensure_session_owner(user_id, session_id)
        record = {
            **payload.model_dump(mode="json"),
            "id": str(uuid.uuid4()),
            "session_id": session_id,
            "user_id": user_id,
        }
        response = await run_blocking(
            lambda: self._client.table("graph_chat_messages").insert(record).execute()
        )
        rows = response.data or []
        if not rows:
            raise ProjectRepositoryError("Failed to create chat message")

        # Bump session updated_at for ordering
        await run_blocking(
            lambda: self._client.table("graph_chat_sessions")
            .update({"updated_at": datetime.now(timezone.utc).isoformat()})
            .eq("id", session_id)
            .eq("user_id", session.user_id)
            .execute()
        )

        return ChatMessageResponse.model_validate(rows[0])

    async def _get_project(self, user_id: str, project_id: str) -> ProjectResponse:
        response = await run_blocking(
            lambda: self._client.table("graph_projects")
            .select("*")
            .eq("user_id", user_id)
            .eq("id", project_id)
            .single()
            .execute()
        )
        if not response.data:
            raise ProjectNotFoundError(f"Project {project_id} not found")
        return ProjectResponse.model_validate(self._normalize_project(response.data))

    async def _ensure_project_owner(self, user_id: str, project_id: str) -> ProjectResponse:
        return await self._get_project(user_id, project_id)

    async def _get_chat_session(self, user_id: str, session_id: str) -> ChatSessionResponse:
        response = await run_blocking(
            lambda: self._client.table("graph_chat_sessions")
            .select("*")
            .eq("user_id", user_id)
            .eq("id", session_id)
            .single()
            .execute()
        )
        if not response.data:
            raise ChatSessionNotFoundError(f"Chat session {session_id} not found")
        return ChatSessionResponse.model_validate(response.data)

    async def _ensure_session_owner(self, user_id: str, session_id: str) -> ChatSessionResponse:
        return await self._get_chat_session(user_id, session_id)

    @staticmethod
    def _normalize_project(record: dict[str, Any]) -> dict[str, Any]:
        canvas = record.get("canvas")
        if isinstance(canvas, str):
            # Supabase can return jsonb as string depending on configuration
            import json

            record["canvas"] = json.loads(canvas)
        return record
