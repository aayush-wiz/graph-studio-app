from __future__ import annotations

import logging
import uuid

from app.schemas.session import SessionCreate, SessionEvent
from app.services.supabase_client import get_supabase_client
from app.utils.concurrency import run_blocking

logger = logging.getLogger(__name__)


class SessionRepository:
    def __init__(self) -> None:
        self._client = get_supabase_client()

    async def list_events(self, user_id: str, limit: int = 50) -> list[SessionEvent]:
        try:
            response = await run_blocking(
                lambda: self._client.table("sessions")
                .select("*")
                .eq("user_id", user_id)
                .order("created_at", desc=True)
                .limit(limit)
                .execute()
            )
        except Exception:  # noqa: BLE001
            logger.debug("Sessions table not available yet; returning empty list")
            return []

        rows = response.data or []
        return [SessionEvent.model_validate(row) for row in rows]

    async def log_event(self, user_id: str, payload: SessionCreate) -> None:
        record = payload.model_dump(mode="json")
        record.setdefault("id", str(uuid.uuid4()))
        record["user_id"] = user_id
        try:
            await run_blocking(lambda: self._client.table("sessions").insert(record).execute())
        except Exception:  # noqa: BLE001
            logger.warning("Failed to persist session event", exc_info=True)
