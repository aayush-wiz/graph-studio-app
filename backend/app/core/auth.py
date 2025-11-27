from __future__ import annotations

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.schemas.auth import AuthenticatedUser
from app.services.supabase_client import get_supabase_client
from app.utils.concurrency import run_blocking

security_scheme = HTTPBearer(auto_error=False)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security_scheme),
) -> AuthenticatedUser:
    if credentials is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authorization header missing")
    token = credentials.credentials.strip()
    return await authenticate_token(token)


async def authenticate_token(token: str) -> AuthenticatedUser:
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid authorization token")

    client = get_supabase_client()

    try:
        user_response = await run_blocking(lambda: client.auth.get_user(token))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Failed to validate session") from exc

    user = user_response.user
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Unauthorized")

    return AuthenticatedUser(
        id=user.id,
        email=user.email,
        raw_app_metadata=user.app_metadata,
        raw_user_metadata=user.user_metadata,
    )
