from __future__ import annotations

from fastapi import APIRouter

from app.api.routes import animations, graphs, models, auth, sessions, projects, stream, attachments, google

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(google.router)
api_router.include_router(models.router)
api_router.include_router(graphs.router)
api_router.include_router(animations.router)
api_router.include_router(sessions.router)
api_router.include_router(projects.router)
api_router.include_router(stream.router)
api_router.include_router(attachments.router)

__all__ = ["api_router"]
