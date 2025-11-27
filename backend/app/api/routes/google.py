from __future__ import annotations

from urllib.parse import urlencode, urlparse
import os
import time
import io
import csv
from typing import Any
import re

import httpx

from fastapi import APIRouter, Depends, HTTPException, Request
import logging
from fastapi.responses import RedirectResponse, JSONResponse

from app.core.auth import get_current_user, authenticate_token
from app.core.settings import settings
from app.schemas.auth import AuthenticatedUser
from app.schemas.attachment import AttachmentInfo, AttachmentUploadResponse

# Session-scoped dataset hints persistence (tmp file store, aligned with models route)
import json
from pathlib import Path

TMP_BASE_DIR = (Path(__file__).resolve().parents[3] / "tmp" / "dataset_hints")
TMP_BASE_DIR.mkdir(parents=True, exist_ok=True)

def _safe_session_id(session_id: str | None) -> str:
    if not session_id:
        return "default"
    return "".join(ch for ch in session_id if ch.isalnum() or ch in ("-", "_"))

def _session_hints_path(session_id: str | None) -> Path:
    return TMP_BASE_DIR / f"hints_{_safe_session_id(session_id)}.json"

def _session_data_path(session_id: str | None) -> Path:
    return TMP_BASE_DIR / f"data_{_safe_session_id(session_id)}.csv"

def _save_session_hints(session_id: str | None, hints: dict) -> None:
    try:
        p = _session_hints_path(session_id)
        with p.open("w", encoding="utf-8") as f:
            json.dump(hints, f, ensure_ascii=False, default=str)
        logger.info("[google:hints_store:save] session=%s path=%s keys=%s", _safe_session_id(session_id), str(p), list(hints.keys()))
    except Exception as e:  # noqa: BLE001
        logger.info("[google:hints_store:save:error] session=%s err=%s", _safe_session_id(session_id), str(e))


router = APIRouter(prefix="/api/google", tags=["google"])
logger = logging.getLogger(__name__)


# Ephemeral in-memory token store keyed by user id (or state)
# For development/testing only. In production, persist to a secure store.
_GOOGLE_TOKENS: dict[str, dict[str, Any]] = {}
_REDIRECT_BASE_BY_STATE: dict[str, str] = {}
_REDIRECT_URL_BY_STATE: dict[str, str] = {}

# Upload root path (must match the StaticFiles mount in app/main.py)
_UPLOAD_ROOT = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "..", "storage", "uploads")
)

def _safe_filename(name: str) -> str:
    keep = [c if c.isalnum() or c in ("_", "-", ".", " ") else "_" for c in name]
    return "".join(keep).strip() or "sheet.csv"

def _get_tokens(user_key: str) -> dict[str, Any] | None:
    return _GOOGLE_TOKENS.get(user_key)

async def _refresh_tokens_if_needed(user_key: str) -> dict[str, Any] | None:
    tokens = _GOOGLE_TOKENS.get(user_key)
    if not tokens:
        return None
    expires_at = tokens.get("expires_at")
    # Refresh 60s before expiry
    if isinstance(expires_at, (int, float)) and time.time() < (expires_at - 60):
        return tokens


def _mask(value: str | None, left: int = 6, right: int = 6) -> str | None:
    if not value:
        return None
    if len(value) <= left + right:
        return value
    return f"{value[:left]}...{value[-right:]}"


@router.get("/auth/debug")
async def google_auth_debug() -> JSONResponse:
    """Expose sanitized Google OAuth settings for debugging configuration issues.

    Does not leak secrets; only shows masked values and lengths.
    """
    client_id = settings.google_client_id
    client_secret = settings.google_client_secret or ""
    redirect_uri = settings.google_redirect_uri or "http://localhost:8000/api/google/auth/callback"
    frontend = settings.frontend_base_url or "http://localhost:3001"

    return JSONResponse(
        {
            "client_id_masked": _mask(client_id),
            "client_secret_masked": _mask(client_secret, left=4, right=4),
            "client_secret_len": len(client_secret),
            "redirect_uri": redirect_uri,
            "frontend_base_url": frontend,
        }
    )

    refresh_token = tokens.get("refresh_token")
    if not refresh_token:
        return tokens

    async with httpx.AsyncClient(timeout=20) as client:
        resp = await client.post(
            "https://oauth2.googleapis.com/token",
            data={
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "grant_type": "refresh_token",
                "refresh_token": refresh_token,
            },
        )
        resp.raise_for_status()
        data = resp.json()
        tokens["access_token"] = data.get("access_token")
        if data.get("expires_in"):
            tokens["expires_at"] = time.time() + float(data["expires_in"])  # type: ignore[arg-type]
        _GOOGLE_TOKENS[user_key] = tokens
        return tokens


@router.get("/auth/start")
async def google_auth_start(request: Request) -> RedirectResponse:
    """Redirect the user to Google's OAuth consent screen.

    Requires `google_client_id` to be set in environment. If `google_redirect_uri` is empty,
    defaults to `http://localhost:8000/api/google/auth/callback`.
    """
    client_id = settings.google_client_id
    if not client_id:
        raise HTTPException(status_code=500, detail="Google OAuth not configured: google_client_id missing")

    redirect_uri = settings.google_redirect_uri or "http://localhost:8000/api/google/auth/callback"
    # Try to derive user id from optional Authorization header (Bearer token)
    user_id: str | None = None
    try:
        # Prefer token passed as query parameter for redirect-based flow
        token_param = request.query_params.get("token")
        if token_param:
            user = await authenticate_token(token_param)
            user_id = user.id
        else:
            auth_header = request.headers.get("Authorization")
            if auth_header and auth_header.lower().startswith("bearer "):
                token = auth_header.split(" ", 1)[1].strip()
                user = await authenticate_token(token)
                user_id = user.id
    except Exception:
        # If token is invalid or missing, proceed without binding to a user
        user_id = None

    # Capture the frontend origin and optional path to ensure we redirect back to the exact URL
    redirect_base_param = request.query_params.get("redirect_base")
    redirect_path_param = request.query_params.get("redirect_path") or "/"
    if redirect_base_param:
        try:
            rb = urlparse(redirect_base_param)
            if rb.scheme in {"http", "https"} and rb.netloc:
                base = f"{rb.scheme}://{rb.netloc}"
                _REDIRECT_BASE_BY_STATE[user_id or "anonymous"] = base
                # Store the full URL (origin + path), defaulting to root
                safe_path = redirect_path_param if redirect_path_param.startswith("/") else "/"
                _REDIRECT_URL_BY_STATE[user_id or "anonymous"] = base + safe_path
        except Exception:
            # ignore malformed values
            pass

    params = {
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        # Request minimal scopes needed to list and read sheets
        # - drive.metadata.readonly: list spreadsheet files
        # - spreadsheets.readonly: read sheet contents
        "scope": " ".join([
            "https://www.googleapis.com/auth/drive.metadata.readonly",
            "https://www.googleapis.com/auth/spreadsheets.readonly",
        ]),
        "access_type": "offline",
        "prompt": "consent",
        "state": user_id or "anonymous",
    }
    logger.info(
        "[google_start] redirecting to Google consent: client_id=%s redirect_uri=%s state=%s",
        (client_id or "")[0:6] + "...",
        redirect_uri,
        user_id or "anonymous",
    )
    url = "https://accounts.google.com/o/oauth2/v2/auth?" + urlencode(params)
    return RedirectResponse(url)


@router.get("/auth/callback")
async def google_auth_callback(request: Request) -> RedirectResponse:
    """Handle OAuth callback: exchange `code` for tokens and store per-user.

    Tokens are stored in-memory for development. The frontend is redirected back
    with `?gsheets=connected` to trigger UI updates.
    """
    code = request.query_params.get("code")
    state = request.query_params.get("state") or "anonymous"
    if not code:
        frontend = _resolve_frontend_for_state(request, state)
        sep = "&" if "?" in frontend else "?"
        return RedirectResponse(f"{frontend}{sep}gsheets=error_no_code")

    client_id = settings.google_client_id
    client_secret = settings.google_client_secret
    redirect_uri = settings.google_redirect_uri or "http://localhost:8000/api/google/auth/callback"
    if not client_id or not client_secret:
        raise HTTPException(status_code=500, detail="Google OAuth not configured")

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            resp = await client.post(
                "https://oauth2.googleapis.com/token",
                data={
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "code": code,
                    "grant_type": "authorization_code",
                    "redirect_uri": redirect_uri,
                },
            )
            resp.raise_for_status()
            data = resp.json()
    except httpx.HTTPStatusError as exc:  # noqa: BLE001
        # Surface Google's error payload for easier debugging (e.g., invalid_client, redirect_uri_mismatch)
        payload: dict[str, Any] | None = None
        try:
            payload = exc.response.json()
        except Exception:
            payload = {"status_code": exc.response.status_code, "text": exc.response.text}

        message = payload.get("error_description") or payload.get("error") or "Token exchange failed"
        # Log detailed context to help diagnose 401s
        safe_client_id = (client_id or "")[0:6] + "..." + (client_id or "")[-6:]
        logger.error(
            "[google_callback] token exchange failed: status=%s error=%s client_id=%s redirect_uri=%s",
            exc.response.status_code,
            message,
            safe_client_id,
            redirect_uri,
        )

        # Redirect back to frontend with explicit error instead of returning a bare 401
        frontend = _resolve_frontend_for_state(request, state)
        sep = "&" if "?" in frontend else "?"
        error_code = payload.get("error") or str(exc.response.status_code)
        error_desc = message.replace(" ", "+")[:200]
        return RedirectResponse(f"{frontend}{sep}gsheets=error_{error_code}&msg={error_desc}")
    except httpx.HTTPError as exc:  # noqa: BLE001
        # Log network/transport errors
        logger.error("[google_callback] http error during token exchange: %s", exc)
        frontend = _resolve_frontend_for_state(request, state)
        sep = "&" if "?" in frontend else "?"
        return RedirectResponse(f"{frontend}{sep}gsheets=error_http&msg={str(exc).replace(' ', '+')[:200]}")

    access_token = data.get("access_token")
    refresh_token = data.get("refresh_token")
    expires_in = data.get("expires_in")
    if not access_token:
        raise HTTPException(status_code=502, detail="Missing access_token from Google")

    _GOOGLE_TOKENS[state] = {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "expires_at": time.time() + float(expires_in or 3600),  # type: ignore[arg-type]
        "scope": data.get("scope"),
        "token_type": data.get("token_type"),
    }

    frontend = _resolve_frontend_for_state(request, state)
    sep = "&" if "?" in frontend else "?"
    return RedirectResponse(f"{frontend}{sep}gsheets=connected")


def _resolve_frontend_base_url(request: Request) -> str:
    """Determine the best frontend base URL for post-auth redirect.

    Prefer configured `settings.frontend_base_url`. If the incoming request's
    `Origin` or `Referer` host differs (e.g., dev server running on another port),
    use that origin to avoid redirecting users to the wrong port.
    """
    configured = settings.frontend_base_url or "http://localhost:3001"

    origin = request.headers.get("Origin") or request.headers.get("Referer")
    if origin:
        try:
            o = urlparse(origin)
            c = urlparse(configured)
            if o.scheme in {"http", "https"} and o.netloc:
                # If the netloc (host:port) differs, favor the actual origin
                if o.netloc != c.netloc:
                    return f"{o.scheme}://{o.netloc}"
        except Exception:
            # Fall back to configured value on parse errors
            pass

    return configured


def _resolve_frontend_for_state(request: Request, state: str) -> str:
    """Resolve frontend base prioritizing a state-provided redirect origin.

    If the OAuth start captured a `redirect_url` (origin+path), use that; otherwise
    if we only have a `redirect_base`, use that; finally fall back to origin/referrer
    detection and the configured `FRONTEND_BASE_URL`.
    """
    ru = _REDIRECT_URL_BY_STATE.pop(state, None)
    if ru:
        return ru
    rb = _REDIRECT_BASE_BY_STATE.pop(state, None)
    if rb:
        return rb
    return _resolve_frontend_base_url(request)


@router.get("/sheets/list")
async def list_google_sheets(current_user: AuthenticatedUser = Depends(get_current_user)) -> JSONResponse:
    """List Google Sheets accessible to the user.

    - Includes My Drive, Shared Drives, and items shared-with-me
    - Uses minimal scopes requested during OAuth (drive.metadata.readonly)
    """
    user_key = current_user.id
    # Tokens may have been stored under 'anonymous' if auth was not bound; try both.
    tokens = _get_tokens(user_key) or _get_tokens("anonymous")
    if not tokens:
        return JSONResponse({"connected": False, "files": []})

    tokens = await _refresh_tokens_if_needed(user_key) or tokens
    access_token = tokens.get("access_token")
    if not access_token:
        return JSONResponse({"connected": False, "files": []})

    headers = {"Authorization": f"Bearer {access_token}"}

    # Base params to search across all drives
    base_params = {
        "fields": "files(id,name,modifiedTime)",
        "pageSize": 100,
        "supportsAllDrives": True,
        "includeItemsFromAllDrives": True,
        "corpora": "allDrives",
        # Note: 'spaces' is ignored when 'corpora=allDrives' but harmless.
        "spaces": "drive",
    }

    files: list[dict[str, str]] = []
    async with httpx.AsyncClient(timeout=30) as client:
        items1: list[dict[str, Any]] = []
        items2: list[dict[str, Any]] = []
        # Query 1 with broader corpora; if it fails, we continue to fallback
        try:
            q1 = "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false"
            resp1 = await client.get(
                "https://www.googleapis.com/drive/v3/files",
                headers=headers,
                params={**base_params, "q": q1},
            )
            resp1.raise_for_status()
            data1 = resp1.json()
            items1 = data1.get("files", [])
        except httpx.HTTPError as exc:
            logger.warning("[google_list] drive list error (q1 allDrives): %s", exc)

        # Query 2: Fallback to shared-with-me even if Q1 failed
        try:
            q2 = "sharedWithMe and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false"
            # Use simpler params for wider compatibility
            fallback_params = {
                "fields": "files(id,name,modifiedTime)",
                "pageSize": 100,
                "spaces": "drive",
                # Avoid corpora/allDrives in fallback to reduce 403s
            }
            resp2 = await client.get(
                "https://www.googleapis.com/drive/v3/files",
                headers=headers,
                params={**fallback_params, "q": q2},
            )
            resp2.raise_for_status()
            data2 = resp2.json()
            items2 = data2.get("files", [])
        except httpx.HTTPError as exc:
            logger.warning("[google_list] drive list error (q2 sharedWithMe): %s", exc)

        # Merge unique by id
        seen: set[str] = set()
        for it in [*items1, *items2]:
            fid = it.get("id")
            if not fid or fid in seen:
                continue
            seen.add(fid)
            files.append({"id": fid, "name": it.get("name") or "Untitled"})

    try:
        logger.info("[google_list] user=%s sheets_count=%d", user_key, len(files))
    except Exception:
        # Logging should never break the response
        pass

    return JSONResponse({"connected": True, "files": files})


@router.post("/sheets/attach")
async def attach_google_sheet(
    sheet_id: str,
    sheet_title: str | None = None,
    channel: str | None = None,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> AttachmentUploadResponse:
    """Fetch the selected Google Sheet contents and save as CSV under /uploads.

    Uses Sheets API (spreadsheets.readonly) to read values, avoiding Drive file-content scopes.
    """
    user_key = current_user.id
    tokens = _get_tokens(user_key) or _get_tokens("anonymous")
    if not tokens:
        raise HTTPException(status_code=401, detail="Google not connected")

    tokens = await _refresh_tokens_if_needed(user_key) or tokens
    access_token = tokens.get("access_token")
    if not access_token:
        raise HTTPException(status_code=401, detail="Google token missing")

    headers = {"Authorization": f"Bearer {access_token}"}
    # Get first sheet title
    async with httpx.AsyncClient(timeout=30) as client:
        # List available sheet titles
        meta_resp = await client.get(
            f"https://sheets.googleapis.com/v4/spreadsheets/{sheet_id}",
            headers=headers,
            params={"fields": "sheets(properties(title))"},
        )
        meta_resp.raise_for_status()
        meta = meta_resp.json()
        sheets = meta.get("sheets", [])
        titles: list[str] = []
        for s in sheets:
            t = s.get("properties", {}).get("title")
            if t:
                titles.append(t)

        # If explicit sheet_title provided and exists, use it; otherwise pick the title
        # that appears most table-like, preferring tabs with many matching rows and
        # meaningful header cells (not just letters A..Z). This avoids picking preface
        # tabs that have wide but non-structured rows.
        selected_title = None
        values: list[list[str]] = []
        if sheet_title and sheet_title in titles:
            selected_title = sheet_title
            resp = await client.get(
                f"https://sheets.googleapis.com/v4/spreadsheets/{sheet_id}/values/{selected_title}",
                headers=headers,
                params={"majorDimension": "ROWS"},
            )
            resp.raise_for_status()
            values = resp.json().get("values", [])
        else:
            best_title = None
            best_score = -1
            best_values: list[list[str]] = []
            # If no titles (edge case), fall back to Sheet1
            if not titles:
                titles = ["Sheet1"]
            for t in titles:
                try:
                    resp = await client.get(
                        f"https://sheets.googleapis.com/v4/spreadsheets/{sheet_id}/values/{t}",
                        headers=headers,
                        params={"majorDimension": "ROWS"},
                    )
                    resp.raise_for_status()
                    vals = resp.json().get("values", [])
                    # Compute a score favoring real tables
                    # 1) Determine dominant width among multi-column rows
                    widths = [len(r) for r in vals if r]
                    multi = [w for w in widths if w >= 2]
                    target_width = 0
                    if multi:
                        # Mode of multi widths
                        unique = sorted(set(multi))
                        target_width = max(unique, key=lambda w: multi.count(w))
                    elif widths:
                        target_width = max(widths)
                    # 2) Count rows that match the target width after the header
                    matched = 0
                    header_idx = 0
                    # Find an early header row matching target width and with meaningful cells
                    def header_quality(row: list[str]) -> int:
                        q = 0
                        for c in row:
                            s = str(c or "").strip()
                            if not s:
                                continue
                            # ignore single letters and pure digits (e.g., column markers)
                            if re.fullmatch(r"[A-Za-z]", s):
                                continue
                            if re.fullmatch(r"\d+", s):
                                continue
                            q += 1
                        return q
                    for idx, r in enumerate(vals):
                        if len(r) == target_width:
                            if header_quality(r) >= max(1, int(target_width * 0.3)):
                                header_idx = idx
                                break
                    for r in vals[header_idx + 1 :]:
                        if len(r) == target_width:
                            matched += 1
                    # 3) Score: prioritize matched rows heavily, then header quality, then width
                    score = matched * 10 + header_quality(vals[header_idx] if vals else []) * 2 + target_width
                    if score > best_score:
                        best_score = score
                        best_title = t
                        best_values = vals
                except httpx.HTTPError as exc:
                    logger.warning("[google_attach] error reading sheet '%s': %s", t, exc)
            selected_title = best_title or (titles[0] if titles else "Sheet1")
            values = best_values

    # Convert to CSV
    csv_buf = io.StringIO()
    writer = csv.writer(csv_buf)
    for row in values:
        writer.writerow(row)
    csv_text = csv_buf.getvalue()
    csv_bytes = csv_text.encode("utf-8")

    # Ensure user upload directory exists
    user_dir = os.path.join(_UPLOAD_ROOT, current_user.id)
    os.makedirs(user_dir, exist_ok=True)
    safe_name = _safe_filename(f"{selected_title}.csv")
    dest_path = os.path.join(user_dir, safe_name)
    with open(dest_path, "wb") as f:
        f.write(csv_bytes)

    try:
        logger.info(
            "[google_attach] user=%s sheet_id=%s title=%s rows=%d dest=%s size_bytes=%d public_url=%s",
            current_user.id,
            sheet_id,
            selected_title,
            max(len(values) - 1, 0),
            dest_path,
            len(csv_bytes),
            f"/uploads/{current_user.id}/{safe_name}",
        )
    except Exception:
        # Logging must not affect functionality
        pass

    public_url = f"/uploads/{current_user.id}/{safe_name}"
    attachment = AttachmentInfo(
        name=safe_name,
        content_type="text/csv",
        size=len(csv_bytes),
        url=public_url,
        metadata={"source": "google", "sheet_id": sheet_id, "sheet_title": selected_title},
    )

    # Build robust dataset hints similar to CSV handling: detect header row and
    # only count rows matching the table width.
    def _fix_header(row: list[str]) -> list[str]:
        names: list[str] = []
        seen: set[str] = set()
        for i, col in enumerate(row):
            name = str(col or "").strip()
            # avoid single letter placeholders
            if re.fullmatch(r"[A-Za-z]", name) or not name:
                name = f"column_{i+1}"
            if name in seen:
                name = f"{name}_{i+1}"
            names.append(name)
            seen.add(name)
        return names

    widths = [len(r) for r in values if r]
    target_width = 0
    multi = [w for w in widths if w >= 2]
    if multi:
        unique = sorted(set(multi))
        target_width = max(unique, key=lambda w: multi.count(w))
    elif widths:
        target_width = max(widths)

    header_idx = 0
    def header_quality(row: list[str]) -> int:
        q = 0
        for c in row:
            s = str(c or "").strip()
            if not s:
                continue
            if re.fullmatch(r"[A-Za-z]", s):
                continue
            if re.fullmatch(r"\d+", s):
                continue
            q += 1
        return q
    for idx, r in enumerate(values):
        if len(r) == target_width:
            if header_quality(r) >= max(1, int(target_width * 0.3)):
                header_idx = idx
                break

    header_raw = values[header_idx] if values else []
    header = _fix_header([str(c or "").strip() for c in header_raw])

    # Collect only rows that match the target width after the header
    matched_rows: list[list[str]] = []
    for r in values[header_idx + 1 :]:
        if len(r) == target_width:
            matched_rows.append(r)

    # Convert sample rows into dicts keyed by header
    sample_dicts: list[dict[str, Any]] = []
    for row in matched_rows[:5]:
        record: dict[str, Any] = {}
        for idx, col in enumerate(header):
            record[col] = row[idx] if idx < len(row) else ""
        sample_dicts.append(record)

    dataset_hints = {
        "format": "csv",
        "delimiter": ",",
        "schema": {str(k): "unknown" for k in header},
        "columns": header,
        "column_count": len(header),
        "row_count": len(matched_rows),
        "sample_rows": sample_dicts,
    }

    # Emit a backend preview log with actual extracted data for verification
    try:
        logger.info(
            "[google_attach_preview] user=%s sheet_id=%s title=%s cols=%d rows=%d header=%s sample_preview=%s",
            current_user.id,
            sheet_id,
            selected_title,
            len(header),
            len(matched_rows),
            json.dumps(header),
            json.dumps(sample_dicts[:3]),
        )
    except Exception:
        pass

    # If a chat stream channel was provided, persist enriched hints for the session
    if channel:
        try:
            # Save a temporary copy of the full CSV under the session tmp dir
            tmp_csv_path = _session_data_path(channel)
            try:
                with tmp_csv_path.open("wb") as f:
                    f.write(csv_bytes)
                logger.info(
                    "[google:hints_store:data] session=%s tmp_csv=%s size_bytes=%d",
                    _safe_session_id(channel),
                    str(tmp_csv_path),
                    len(csv_bytes),
                )
            except Exception as exc:  # noqa: BLE001
                logger.warning("[google:hints_store:data:error] session=%s err=%s", _safe_session_id(channel), str(exc))

            enriched = {
                **dataset_hints,
                "dataset_url": public_url,
                "dataset_tmp_path": str(tmp_csv_path),
                "attachment": {
                    "name": attachment.name,
                    "content_type": attachment.content_type,
                    "size": attachment.size,
                    "url": attachment.url,
                    "metadata": attachment.metadata,
                },
            }
            _save_session_hints(channel, enriched)
        except Exception as exc:  # noqa: BLE001
            logger.warning("[google:hints_store:save:error] session=%s err=%s", _safe_session_id(channel), str(exc))

    # Return enriched hints when a channel is provided so the frontend can persist
    # dataset_url and dataset_tmp_path across the entire chat session.
    enriched_response = dataset_hints
    if channel:
        try:
            enriched_response = {
                **dataset_hints,
                "dataset_url": public_url,
                "dataset_tmp_path": str(_session_data_path(channel)),
                "attachment": {
                    "name": attachment.name,
                    "content_type": attachment.content_type,
                    "size": attachment.size,
                    "url": attachment.url,
                    "metadata": attachment.metadata,
                },
            }
        except Exception:
            enriched_response = dataset_hints
    return AttachmentUploadResponse(attachment=attachment, dataset_hints=enriched_response)