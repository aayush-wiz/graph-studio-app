from __future__ import annotations

from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status, Response
import logging
import json
import os
from pathlib import Path

from app.core.auth import get_current_user
from app.schemas.auth import AuthenticatedUser
from app.schemas.graph import GraphGenerationRequest, GraphGenerationResponse
from app.schemas.model import ModelListResponse
from app.schemas.project import ChatMessageCreate
from app.services.graph_agent import GraphAgentError, run_graph_chat_agent
from app.services.openrouter import OpenRouterError, list_models
from app.services.project_repository import ChatSessionNotFoundError, ProjectRepository

router = APIRouter(prefix="/api/models", tags=["models"]) 
logger = logging.getLogger("uvicorn.error")

# Session-scoped dataset_hints persistence (tmp file store)
TMP_BASE_DIR = (Path(__file__).resolve().parents[3] / "tmp" / "dataset_hints")
TMP_BASE_DIR.mkdir(parents=True, exist_ok=True)

def _safe_session_id(session_id: str | None) -> str:
    if not session_id:
        return "default"
    return "".join(ch for ch in session_id if ch.isalnum() or ch in ("-", "_"))

def _session_hints_path(session_id: str | None) -> Path:
    return TMP_BASE_DIR / f"hints_{_safe_session_id(session_id)}.json"

def save_session_hints(session_id: str | None, hints: dict) -> None:
    try:
        p = _session_hints_path(session_id)
        with p.open("w", encoding="utf-8") as f:
            json.dump(hints, f, ensure_ascii=False, default=str)
        logger.info("[hints_store:save] session=%s path=%s keys=%s", _safe_session_id(session_id), str(p), list(hints.keys()))
    except Exception as e:
        logger.info("[hints_store:save:error] session=%s err=%s", _safe_session_id(session_id), str(e))

def load_session_hints(session_id: str | None) -> dict | None:
    try:
        p = _session_hints_path(session_id)
        if not p.exists():
            return None
        with p.open("r", encoding="utf-8") as f:
            data = json.load(f)
        logger.info("[hints_store:load] session=%s path=%s keys=%s", _safe_session_id(session_id), str(p), list(data.keys()) if isinstance(data, dict) else [])
        return data if isinstance(data, dict) else None
    except Exception as e:
        logger.info("[hints_store:load:error] session=%s err=%s", _safe_session_id(session_id), str(e))
        return None

def clear_session_hints(session_id: str | None) -> None:
    try:
        p = _session_hints_path(session_id)
        if p.exists():
            p.unlink()
            logger.info("[hints_store:clear] session=%s path=%s", _safe_session_id(session_id), str(p))
        # Also clear any persisted session CSV data if present
        data_p = TMP_BASE_DIR / f"data_{_safe_session_id(session_id)}.csv"
        if data_p.exists():
            data_p.unlink()
            logger.info("[hints_store:clear:data] session=%s path=%s", _safe_session_id(session_id), str(data_p))
    except Exception as e:
        logger.info("[hints_store:clear:error] session=%s err=%s", _safe_session_id(session_id), str(e))


@router.get("", response_model=ModelListResponse)
async def get_openrouter_models() -> ModelListResponse:
    items = await list_models()
    return ModelListResponse(items=items)


@router.post("/generate", response_model=GraphGenerationResponse)
async def generate_graph_via_model(
    payload: GraphGenerationRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> GraphGenerationResponse:
    try:
        session_id = payload.stream_channel or current_user.id
        # Persist or merge dataset_hints with any session-scoped enriched hints
        cached = load_session_hints(session_id)
        if isinstance(payload.dataset_hints, dict) and payload.dataset_hints:
            if cached:
                try:
                    merged = {**payload.dataset_hints, **cached}
                    payload.dataset_hints = merged
                    save_session_hints(session_id, merged)
                    logger.info(
                        "[generate:hints_merge] session=%s merged keys=%s",
                        _safe_session_id(session_id),
                        list(merged.keys()),
                    )
                except Exception as exc:
                    logger.info("[generate:hints_merge:error] session=%s err=%s", _safe_session_id(session_id), str(exc))
            else:
                save_session_hints(session_id, payload.dataset_hints)
        else:
            # No hints provided in this request; try to load previously saved hints
            if cached:
                payload.dataset_hints = cached
                logger.info("[generate:hints_restore] session=%s restored_from_tmp keys=%s", _safe_session_id(session_id), list(cached.keys()))

        # Log start of request and dataset_hints summary
        hints = payload.dataset_hints or {}
        keys = list(hints.keys()) if isinstance(hints, dict) else []
        rows_count = 0
        filtered_count = 0
        cols_count = 0
        try:
            sample_rows = hints.get("sample_rows")
            rows_count = len(sample_rows) if isinstance(sample_rows, list) else rows_count
        except Exception:
            pass
        try:
            filtered_rows = hints.get("filtered_rows")
            filtered_count = len(filtered_rows) if isinstance(filtered_rows, list) else filtered_count
        except Exception:
            pass
        try:
            schema = hints.get("schema")
            cols_count = len(schema.keys()) if isinstance(schema, dict) else cols_count
        except Exception:
            pass
        logger.info(
            "[generate:start] user=%s model=%s prompt_len=%d dataset_hints_keys=%s rows=%d filtered=%d cols=%d",
            current_user.id,
            payload.model,
            len(payload.prompt or ""),
            keys,
            rows_count,
            filtered_count,
            cols_count,
        )

        # Extra arrival logs: FULL dataset_hints JSON (no truncation)
        try:
            if isinstance(hints, dict) and hints:
                raw_full = json.dumps(hints, default=str)
                logger.info("[generate:hints_raw_full] %s", raw_full)
            else:
                logger.info("[generate:hints_raw_full] dataset_hints is empty or not a dict")
        except Exception:
            logger.info("[generate:hints_raw_full] failed to serialize dataset_hints")

        result = await run_graph_chat_agent(payload, stream_user_id=current_user.id)

        try:
            has_payload = result.payload is not None and isinstance(result.payload.data, list)
            traces = len(result.payload.data) if has_payload else 0
            logger.info(
                "[generate:done] user=%s model=%s stage=%s chart_type=%s traces=%d",
                current_user.id,
                result.model,
                getattr(result, "agent_stage", None),
                getattr(result, "chart_type", None),
                traces,
            )
        except Exception:
            logger.info("[generate:done] user=%s completed", current_user.id)

        # CRITICAL FIX: Save assistant message to database immediately after generation
        # This ensures messages persist even if frontend save fails
        await _persist_assistant_message(
            current_user.id,
            payload.stream_channel,
            result,
            logger,
        )

        return result
    except (GraphAgentError, OpenRouterError) as exc:
        logger.error("[generate:error] user=%s model=%s err=%s", current_user.id, payload.model, str(exc))
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


async def _persist_assistant_message(
    user_id: str,
    session_id: str | None,
    response: GraphGenerationResponse,
    log: logging.Logger,
) -> None:
    """Persist assistant message to database after graph generation.
    
    This is critical for ensuring messages persist across page refreshes.
    Errors are logged but do not break the request.
    """
    if not session_id:
        log.warning("[persist_message:skip] session_id is missing, skipping persistence")
        return

    try:
        repo = ProjectRepository()
        
        # Determine content based on agent stage
        agent_stage = response.agent_stage or "graph_generated"
        if agent_stage == "clarifying":
            content = response.follow_up_question or response.summary or "Could you clarify what you need in the chart?"
        else:
            # For graph_generated, create descriptive content
            descriptor = f" ({response.chart_type})" if response.chart_type else ""
            summary = response.summary or "Generated a visualization draft."
            content = f"Model: {response.model}{descriptor}\n\n{summary}"
        
        # Prepare metadata with figure and full response
        metadata: dict[str, Any] = {
            "figure": response.payload.model_dump(mode="json") if response.payload else None,
            "response": response.model_dump(mode="json"),
            "promptSnapshot": None,
        }
        
        # Create message payload
        message_payload = ChatMessageCreate(
            role="assistant",
            content=content,
            attachments=None,
            metadata=metadata,
        )
        
        # Save to database
        await repo.create_chat_message(user_id, session_id, message_payload)
        log.info(
            "[persist_message:success] user=%s session=%s stage=%s",
            user_id,
            session_id,
            agent_stage,
        )
        
    except ChatSessionNotFoundError:
        log.warning(
            "[persist_message:skip] session not found user=%s session=%s, skipping persistence",
            user_id,
            session_id,
        )
    except Exception as exc:
        # Log error but don't break the request
        log.error(
            "[persist_message:error] user=%s session=%s error=%s",
            user_id,
            session_id,
            str(exc),
            exc_info=True,
        )


@router.delete("/session-hints/{channel}", status_code=status.HTTP_204_NO_CONTENT, response_class=Response)
async def delete_session_hints(channel: str, current_user: AuthenticatedUser = Depends(get_current_user)) -> Response:
    """Explicitly clear saved dataset_hints for a given stream channel (chat session)."""
    clear_session_hints(channel)
    logger.info("[hints_store:clear:api] user=%s session=%s", current_user.id, _safe_session_id(channel))
    return Response(status_code=status.HTTP_204_NO_CONTENT)
