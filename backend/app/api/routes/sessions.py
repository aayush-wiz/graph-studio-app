from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.auth import get_current_user
from app.schemas.auth import AuthenticatedUser
from app.schemas.session import SessionListResponse
from app.services.session_repository import SessionRepository

router = APIRouter(prefix="/api/sessions", tags=["sessions"])


@router.get("", response_model=SessionListResponse)
async def list_session_events(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> SessionListResponse:
    repo = SessionRepository()
    items = await repo.list_events(current_user.id)
    return SessionListResponse(items=items)
