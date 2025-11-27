from __future__ import annotations

from typing import Any
import json

from app.schemas.graph import GraphCreate, GraphResponse, GraphUpdate
from app.services.supabase_client import get_supabase_client
from app.utils.concurrency import run_blocking


class GraphRepositoryError(RuntimeError):
    pass


class GraphNotFoundError(GraphRepositoryError):
    pass


class GraphRepository:
    def __init__(self) -> None:
        self._client = get_supabase_client()

    async def list_graphs(self, user_id: str) -> list[GraphResponse]:
        response = await run_blocking(
            lambda: self._client.table("graphs")
            .select("*")
            .eq("user_id", user_id)
            .order("updated_at", desc=True)
            .execute()
        )
        rows = response.data or []
        return [GraphResponse.model_validate(self._normalize_row(row)) for row in rows]

    async def get_graph(self, user_id: str, graph_id: str) -> GraphResponse:
        response = await run_blocking(
            lambda: self._client.table("graphs")
            .select("*")
            .eq("user_id", user_id)
            .eq("id", graph_id)
            .single()
            .execute()
        )
        if not response.data:
            raise GraphNotFoundError(f"Graph {graph_id} not found")
        return GraphResponse.model_validate(self._normalize_row(response.data))

    async def create_graph(self, user_id: str, payload: GraphCreate) -> GraphResponse:
        record = {
            **payload.model_dump(mode="json"),
            "user_id": user_id,
        }
        response = await run_blocking(
            lambda: self._client.table("graphs").insert(record).select("*").execute()
        )
        rows = response.data or []
        if not rows:
            raise GraphRepositoryError("Failed to create graph")
        return GraphResponse.model_validate(self._normalize_row(rows[0]))

    async def update_graph(self, user_id: str, graph_id: str, payload: GraphUpdate) -> GraphResponse:
        changes = payload.model_dump(mode="json", exclude_unset=True, exclude_none=True)
        if not changes:
            return await self.get_graph(user_id, graph_id)

        response = await run_blocking(
            lambda: self._client.table("graphs")
            .update(changes)
            .eq("user_id", user_id)
            .eq("id", graph_id)
            .select("*")
            .execute()
        )
        rows = response.data or []
        if not rows:
            raise GraphNotFoundError(f"Graph {graph_id} not found")
        return GraphResponse.model_validate(self._normalize_row(rows[0]))

    async def delete_graph(self, user_id: str, graph_id: str) -> None:
        response = await run_blocking(
            lambda: self._client.table("graphs")
            .delete()
            .eq("user_id", user_id)
            .eq("id", graph_id)
            .execute()
        )
        if response.data is None:
            # Supabase returns empty data for delete success; we double-check row count if available
            return
        if not response.data:
            raise GraphNotFoundError(f"Graph {graph_id} not found")

    @staticmethod
    def _normalize_row(row: dict[str, Any]) -> dict[str, Any]:
        if "payload" in row and isinstance(row["payload"], str):
            # Supabase may persist JSON as string depending on configuration
            row["payload"] = json.loads(row["payload"])
        return row
