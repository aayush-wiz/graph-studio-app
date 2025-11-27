from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Path, Response, status

from app.core.auth import get_current_user
from app.schemas.auth import AuthenticatedUser
from app.schemas.graph import AnimationPreset, AnimationPresetCreate, AnimationPresetListResponse
from app.services.animation_repository import (
    AnimationPresetNotFound,
    AnimationRepository,
    AnimationRepositoryError,
)

router = APIRouter(prefix="/api/animations", tags=["animations"])


@router.get("/presets", response_model=AnimationPresetListResponse)
async def list_animation_presets(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> AnimationPresetListResponse:
    repo = AnimationRepository()
    items = await repo.list_presets(current_user.id)
    return AnimationPresetListResponse(items=items)


@router.post("/presets", response_model=AnimationPreset, status_code=status.HTTP_201_CREATED)
async def create_animation_preset(
    payload: AnimationPresetCreate,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> AnimationPreset:
    repo = AnimationRepository()
    try:
        return await repo.create_preset(current_user.id, payload)
    except AnimationRepositoryError as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc)) from exc


@router.delete("/presets/{preset_id}", status_code=status.HTTP_204_NO_CONTENT, response_class=Response)
async def delete_animation_preset(
    preset_id: str = Path(..., description="Preset identifier"),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    repo = AnimationRepository()
    try:
        await repo.delete_preset(current_user.id, preset_id)
    except AnimationPresetNotFound as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
