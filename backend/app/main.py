from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import os
from app.api import api_router
from app.core.settings import settings


def create_app() -> FastAPI:
    app = FastAPI(title=settings.project_name, version="0.1.0")

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(api_router)

    # Serve uploaded files under /uploads
    base_dir = os.path.dirname(__file__)
    upload_root = os.path.abspath(os.path.join(base_dir, "..", "storage", "uploads"))
    os.makedirs(upload_root, exist_ok=True)
    app.mount("/uploads", StaticFiles(directory=upload_root), name="uploads")

    @app.get("/health", tags=["health"])
    async def health_check() -> dict[str, str]:
        return {"status": "ok"}

    return app


app = create_app()
