from __future__ import annotations

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.core.auth import authenticate_token
from app.services.stream_manager import stream_manager

router = APIRouter()


@router.websocket("/ws/stream")
async def stream_endpoint(websocket: WebSocket) -> None:
    token = websocket.query_params.get("token")
    channel = websocket.query_params.get("channel")
    if not token or not channel:
        await websocket.close(code=4401)
        return

    user = await authenticate_token(token)

    await stream_manager.connect(user.id, channel, websocket)

    try:
        while True:
            # We don't expect messages from the client, but keep the connection alive.
            await websocket.receive_text()
    except WebSocketDisconnect:
        await stream_manager.disconnect(user.id, channel, websocket)
    except Exception:
        await stream_manager.disconnect(user.id, channel, websocket)
        raise
