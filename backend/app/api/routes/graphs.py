from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Path, Response, status

from app.core.auth import get_current_user
from app.schemas.auth import AuthenticatedUser
from app.schemas.graph import GraphCreate, GraphListResponse, GraphResponse, GraphUpdate
from app.services.graph_repository import GraphNotFoundError, GraphRepository

router = APIRouter(prefix="/api/graphs", tags=["graphs"])


@router.get("", response_model=GraphListResponse)
async def list_graphs(current_user: AuthenticatedUser = Depends(get_current_user)) -> GraphListResponse:
    repo = GraphRepository()
    items = await repo.list_graphs(current_user.id)
    return GraphListResponse(items=items)


@router.post("", response_model=GraphResponse, status_code=status.HTTP_201_CREATED)
async def create_graph(
    payload: GraphCreate,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> GraphResponse:
    repo = GraphRepository()
    return await repo.create_graph(current_user.id, payload)


@router.get("/{graph_id}", response_model=GraphResponse)
async def get_graph(
    graph_id: str = Path(..., description="Graph identifier"),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> GraphResponse:
    repo = GraphRepository()
    try:
        return await repo.get_graph(current_user.id, graph_id)
    except GraphNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.put("/{graph_id}", response_model=GraphResponse)
async def update_graph(
    payload: GraphUpdate,
    graph_id: str = Path(..., description="Graph identifier"),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> GraphResponse:
    repo = GraphRepository()
    try:
        return await repo.update_graph(current_user.id, graph_id, payload)
    except GraphNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.delete("/{graph_id}", status_code=status.HTTP_204_NO_CONTENT, response_class=Response)
async def delete_graph(
    graph_id: str = Path(..., description="Graph identifier"),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Response:
    repo = GraphRepository()
    try:
        await repo.delete_graph(current_user.id, graph_id)
    except GraphNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
