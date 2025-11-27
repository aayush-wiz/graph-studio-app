from __future__ import annotations

import httpx
from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.core.auth import get_current_user
from app.core.settings import settings
from app.schemas.auth import (
    AuthResponse,
    AuthTokens,
    AuthenticatedUser,
    SignInRequest,
    SignUpRequest,
)
from app.services.supabase_client import (
    get_supabase_anon_client,
    get_supabase_service_client,
)
from app.utils.concurrency import run_blocking

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/sign-in", response_model=AuthResponse)
async def sign_in(payload: SignInRequest) -> AuthResponse:
    client = get_supabase_anon_client()

    result = await run_blocking(
        lambda: client.auth.sign_in_with_password(
            {"email": payload.email, "password": payload.password}
        )
    )

    session = result.session
    user = result.user

    if session is None or user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    tokens = AuthTokens(
        access_token=session.access_token,
        refresh_token=session.refresh_token,
        token_type=session.token_type,
        expires_in=session.expires_in,
    )

    return AuthResponse(
        tokens=tokens,
        user=AuthenticatedUser(
            id=user.id,
            email=user.email,
            raw_app_metadata=user.app_metadata,
            raw_user_metadata=user.user_metadata,
        ),
    )


@router.post("/sign-up", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def sign_up(payload: SignUpRequest) -> AuthResponse:
    if not settings.supabase_service_role_key:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Supabase service key is not configured")

    admin_headers = {
        "apikey": settings.supabase_service_role_key,
        "Authorization": f"Bearer {settings.supabase_service_role_key}",
        "Content-Type": "application/json",
    }
    admin_payload = {
        "email": payload.email,
        "password": payload.password,
        "email_confirm": True,
        "user_metadata": payload.metadata or {},
    }

    async with httpx.AsyncClient(timeout=15.0) as client:
        response = await client.post(
            f"{settings.supabase_url}/auth/v1/admin/users",
            headers=admin_headers,
            json=admin_payload,
        )

    if response.status_code >= 400:
        status_code = status.HTTP_400_BAD_REQUEST
        detail: dict[str, str | int] = {}

        try:
            error_payload = response.json()
        except ValueError:
            error_payload = {"message": response.text or "Unexpected Supabase error"}

        if isinstance(error_payload, dict):
            error_code = str(error_payload.get("error_code") or error_payload.get("code") or "")
            message = str(
                error_payload.get("msg")
                or error_payload.get("message")
                or error_payload.get("error_description")
                or "Supabase signup failed"
            )

            if error_code == "email_exists":
                status_code = status.HTTP_409_CONFLICT

            detail = {"code": error_code or "unknown_error", "message": message}
        else:
            detail = {"code": "unknown_error", "message": str(error_payload)}

        raise HTTPException(status_code=status_code, detail=detail)

    # Automatically sign the user in to provide tokens to the frontend
    return await sign_in(SignInRequest(email=payload.email, password=payload.password))


@router.post("/sign-out", status_code=status.HTTP_204_NO_CONTENT, response_class=Response)
async def sign_out(current_user: AuthenticatedUser = Depends(get_current_user)) -> Response:  # noqa: ARG001
    # Frontend can simply discard the token; we provide this endpoint for symmetry and future enhancements.
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me", response_model=AuthenticatedUser)
async def get_me(current_user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
    return current_user
