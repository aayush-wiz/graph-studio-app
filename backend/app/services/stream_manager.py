from __future__ import annotations

import asyncio
import logging
from collections import defaultdict
from typing import Any, DefaultDict

from fastapi import WebSocket

logger = logging.getLogger(__name__)


class StreamManager:
    """Tracks websocket connections per (user, channel) and broadcasts messages."""

    def __init__(self) -> None:
        self._connections: DefaultDict[str, set[WebSocket]] = defaultdict(set)
        self._lock = asyncio.Lock()

    @staticmethod
    def _make_key(user_id: str, channel: str) -> str:
        return f"{user_id}:{channel}"

    async def connect(self, user_id: str, channel: str, websocket: WebSocket) -> None:
        await websocket.accept()
        key = self._make_key(user_id, channel)
        async with self._lock:
            self._connections[key].add(websocket)

    async def disconnect(self, user_id: str, channel: str, websocket: WebSocket) -> None:
        key = self._make_key(user_id, channel)
        async with self._lock:
            sockets = self._connections.get(key)
            if not sockets:
                return
            sockets.discard(websocket)
            if not sockets:
                self._connections.pop(key, None)

    async def publish(self, user_id: str, channel: str, payload: dict[str, Any]) -> None:
        key = self._make_key(user_id, channel)
        async with self._lock:
            sockets = list(self._connections.get(key, []))
        if not sockets:
            return
        for ws in sockets:
            try:
                await ws.send_json(payload)
            except Exception as exc:  # noqa: BLE001
                logger.warning("Failed to send stream payload: %s", exc, exc_info=True)


stream_manager = StreamManager()
