from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Path, Response, status

from app.core.auth import get_current_user
from app.schemas.auth import AuthenticatedUser
from app.schemas.project import (
    ChatMessageCreate,
    ChatMessageListResponse,
    ChatMessageResponse,
    ChatSessionCreate,
    ChatSessionListResponse,
    ChatSessionResponse,
    ChatSessionUpdate,
    ProjectResponse,
    ProjectSnapshotCreate,
    ProjectUpdate,
)
from app.services.project_repository import (
    ChatSessionNotFoundError,
    ProjectNotFoundError,
    ProjectRepository,
)


router = APIRouter(prefix="/api/projects", tags=["projects"])


@router.get("/current", response_model=ProjectResponse)
async def get_current_project(current_user: AuthenticatedUser = Depends(get_current_user)) -> ProjectResponse:
    repo = ProjectRepository()
    return await repo.get_or_create_project(current_user.id)


@router.patch("/{project_id}", response_model=ProjectResponse)
async def update_project(
    payload: ProjectUpdate,
    project_id: str = Path(..., description="Project identifier"),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ProjectResponse:
    repo = ProjectRepository()
    try:
        return await repo.update_project(current_user.id, project_id, payload)
    except ProjectNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.post("/{project_id}/snapshots", status_code=status.HTTP_201_CREATED, response_class=Response)
async def create_snapshot(
    payload: ProjectSnapshotCreate,
    project_id: str = Path(..., description="Project identifier"),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    repo = ProjectRepository()
    try:
        await repo.create_snapshot(current_user.id, project_id, payload.event_type, payload.payload)
    except ProjectNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return Response(status_code=status.HTTP_201_CREATED)


@router.get("/{project_id}/sessions", response_model=ChatSessionListResponse)
async def list_chat_sessions(
    project_id: str = Path(..., description="Project identifier"),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ChatSessionListResponse:
    repo = ProjectRepository()
    try:
        items = await repo.list_chat_sessions(current_user.id, project_id)
    except ProjectNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return ChatSessionListResponse(items=items)


@router.post("/{project_id}/sessions", response_model=ChatSessionResponse, status_code=status.HTTP_201_CREATED)
async def create_chat_session(
    payload: ChatSessionCreate,
    project_id: str = Path(..., description="Project identifier"),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ChatSessionResponse:
    repo = ProjectRepository()
    try:
        return await repo.create_chat_session(current_user.id, project_id, payload)
    except ProjectNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.patch("/sessions/{session_id}", response_model=ChatSessionResponse)
async def update_chat_session(
    payload: ChatSessionUpdate,
    session_id: str = Path(..., description="Chat session identifier"),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ChatSessionResponse:
    repo = ProjectRepository()
    try:
        return await repo.update_chat_session(current_user.id, session_id, payload)
    except ChatSessionNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("/sessions/{session_id}/messages", response_model=ChatMessageListResponse)
async def list_chat_messages(
    session_id: str = Path(..., description="Chat session identifier"),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ChatMessageListResponse:
    repo = ProjectRepository()
    try:
        items = await repo.list_chat_messages(current_user.id, session_id)
    except ChatSessionNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return ChatMessageListResponse(items=items)


@router.post("/sessions/{session_id}/messages", response_model=ChatMessageResponse, status_code=status.HTTP_201_CREATED)
async def create_chat_message(
    payload: ChatMessageCreate,
    session_id: str = Path(..., description="Chat session identifier"),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ChatMessageResponse:
    repo = ProjectRepository()
    try:
        return await repo.create_chat_message(current_user.id, session_id, payload)
    except ChatSessionNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

