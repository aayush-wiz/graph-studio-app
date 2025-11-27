from __future__ import annotations

import json
import logging
from collections.abc import Mapping
from typing import Any
import re

import httpx
from json_repair import repair_json

from app.core.settings import settings
from app.schemas.graph import GraphGenerationRequest, GraphGenerationResponse, PlotlyFigure
from app.schemas.model import ModelInfo

logger = logging.getLogger("uvicorn.error")

# Comprehensive list of supported Highcharts chart types
SUPPORTED_CHART_TYPES = (
    "Basic Charts: 'line', 'spline', 'area', 'areaspline', 'column', 'bar', 'pie', 'scatter'. "
    "Statistical & Advanced: 'bubble', 'packedbubble', 'boxplot', 'errorbar', 'waterfall', 'funnel', 'pyramid', 'histogram', 'bellcurve'. "
    "Financial/Stock: 'candlestick', 'ohlc', 'heikinashi', 'flags', 'vbp'. "
    "Polar/Radial: 'gauge', 'solidgauge', polar variants (line/area/column with polar: true). "
    "Tree & Structured: 'treemap', 'sunburst', 'icicle', 'treegraph'. "
    "Network & Relationship: 'networkgraph', 'sankey', 'dependencywheel', 'organization', 'arcdiagram'. "
    "Timeline/Special: 'timeline', 'xrange', 'streamgraph', 'vector'. "
    "3D Charts: 3D variants of column, pie, scatter, bubble (requires 3D module). "
    "Map/Geo: 'map', 'mapbubble', 'tilemap', 'flowmap' (requires Highmaps)."
)

DEFAULT_SYSTEM_PROMPT = (
    "You are an expert data visualization assistant. "
    "Generate Plotly-compatible JSON for the requested chart. "
    "Supported chart types include: " + SUPPORTED_CHART_TYPES + " "
    "When 'dataset_hints' is provided, ALWAYS derive labels and values from the actual data. "
    "Prefer 'filtered_rows' when present — these rows are computed from the full session dataset and reflect any filters mentioned in the instructions (e.g., '< 30M'). "
    "If 'filtered_rows' is not present, use 'sample_rows' as a preview together with 'columns'/'schema' to choose correct fields. "
    "Under NO circumstances should you invent or use placeholder labels (e.g., 'VC Firm A', 'Firm B', 'Category A/B', 'Item 1..N'). "
    "Prefer entity/name-like columns (e.g., 'Firm', 'Fund', 'Company', 'Name') for labels and numeric columns for values, based on the user's instructions. "
    "If the instructions require filtering or grouping that cannot be satisfied using the provided 'dataset_hints' (e.g., insufficient rows, ambiguous columns), DO NOT fabricate data. "
    "Instead, return JSON with a concise 'summary' explaining what additional information is needed (e.g., the exact column name for labels, the numeric field to aggregate, or a specific filter value). "
    "In that case, the 'payload' MUST be an empty, valid Plotly spec with 'data': [] and a minimal 'layout' (no dummy labels). "
    "For chart_type, use the appropriate Highcharts type name (e.g., 'spline' for smooth curves, 'bubble' for multi-variable data, 'gauge' for dials, 'sankey' for flow diagrams). "
    "Respond ONLY with JSON matching the schema: {\"summary\": string, \"chart_type\": string, \"payload\": {\"data\": list, \"layout\": object, \"frames\": list?, \"config\": object?}}."
)


class OpenRouterError(RuntimeError):
    """Raised when OpenRouter returns an unexpected response."""


async def generate_graph_from_model(request: GraphGenerationRequest) -> GraphGenerationResponse:
    system_prompt = request.system_prompt or DEFAULT_SYSTEM_PROMPT

    messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]

    # Include prior turns for context, if provided
    if request.history:
        for turn in request.history:
            role = turn.get("role") or "user"
            content = str(turn.get("content") or "")
            if role not in {"user", "assistant", "system"} or not content:
                continue
            messages.append({"role": role, "content": content})

    # Log a compact summary of dataset hints (if present) so we can verify usage
    try:
        if request.dataset_hints:
            hints = request.dataset_hints
            keys = list(hints.keys()) if isinstance(hints, dict) else []
            rows = hints.get("sample_rows") if isinstance(hints, dict) else None
            filtered = hints.get("filtered_rows") if isinstance(hints, dict) else None
            schema = hints.get("schema") if isinstance(hints, dict) else None
            logger.info(
                "[openrouter] forwarding dataset_hints keys=%s rows=%d filtered=%d cols=%d",
                keys,
                len(rows) if isinstance(rows, list) else 0,
                len(filtered) if isinstance(filtered, list) else 0,
                len(schema.keys()) if isinstance(schema, dict) else 0,
            )
            # Compact preview for debugging
            try:
                preview_row_0 = (filtered or rows)[0] if isinstance((filtered or rows), list) and (filtered or rows) else None
                preview_row_1 = (filtered or rows)[1] if isinstance((filtered or rows), list) and len((filtered or rows)) > 1 else None
                schema_keys_preview = list(schema.keys())[:10] if isinstance(schema, dict) else []
                logger.info(
                    "[openrouter] hints_preview row0=%s row1=%s schema_keys=%s",
                    preview_row_0,
                    preview_row_1,
                    schema_keys_preview,
                )
            except Exception:
                logger.info("[openrouter] failed to log hints preview")
    except Exception:
        # Be tolerant of any unexpected hint shapes
        logger.info("[openrouter] dataset_hints present but could not summarize")

    # Final instruction is a structured JSON payload request
    messages.append(
        {
            "role": "user",
            "content": json.dumps(
                {
                    "prompt": request.prompt,
                    "chart_type": request.chart_type,
                    "dataset_hints": request.dataset_hints,
                }
            ),
        }
    )

    headers = {
        "Authorization": f"Bearer {settings.openrouter_api_key}",
        "Content-Type": "application/json",
        "HTTP-Referer": "https://graph-studio.local",
        "X-Title": settings.project_name,
    }

    payload: dict[str, Any] = {
        "model": request.model,
        "messages": messages,
        "response_format": {"type": "json_object"},
    }

    if request.temperature is not None:
        payload["temperature"] = request.temperature

    async with httpx.AsyncClient(base_url=settings.openrouter_base_url, timeout=60.0) as client:
        response = await client.post("/chat/completions", json=payload, headers=headers)
        try:
            response.raise_for_status()
        except httpx.HTTPStatusError as exc:  # noqa: BLE001
            logger.exception("OpenRouter request failed: %s", exc.response.text)
            raise OpenRouterError("OpenRouter request failed") from exc

    body = response.json()
    choices = body.get("choices")
    if not choices:
        raise OpenRouterError("OpenRouter returned no choices")

    message = choices[0].get("message")
    if not isinstance(message, Mapping):
        raise OpenRouterError("Unexpected OpenRouter response message")

    content = message.get("content")
    if not isinstance(content, str):
        raise OpenRouterError("OpenRouter content missing")
    content = content.strip()
    if content.startswith("```"):
        content = re.sub(r"^```(?:json)?\s*", "", content, flags=re.IGNORECASE)
        content = re.sub(r"```$", "", content).strip()

    try:
        parsed = json.loads(content)
    except json.JSONDecodeError:
        try:
            repaired = repair_json(content)
            parsed = json.loads(repaired)
            logger.warning("Repaired invalid JSON from OpenRouter response")
        except Exception as exc:  # noqa: BLE001
            logger.exception("Failed to decode OpenRouter JSON content: %s", content)
            raise OpenRouterError("OpenRouter returned invalid JSON") from exc

    chart_type = parsed.get("chart_type") or request.chart_type
    payload_dict = parsed.get("payload")
    if not isinstance(payload_dict, Mapping):
        raise OpenRouterError("OpenRouter payload missing")

    figure = PlotlyFigure.model_validate(_normalize_plotly_payload(payload_dict))
    # Detect placeholder labels (e.g., "VC Firm A", "Category 1", "Item 2")
    try:
        if _has_placeholder_labels(figure):
            examples = _placeholder_examples(figure)
            summary_hint = (
                parsed.get("summary")
                or (
                    "Detected placeholder labels in the generated chart"
                    + (f": {', '.join(examples)}" if examples else "")
                    + ". Please specify which column should be used for labels (e.g., 'Fund', 'Firm', 'Company', 'Name') and which numeric field to aggregate (e.g., 'Amount Raised', 'Funding')."
                )
            )

            empty_fig = PlotlyFigure(data=[], layout=None, frames=None, config=None)
            return GraphGenerationResponse(
                model=request.model,
                chart_type=chart_type,
                payload=empty_fig,
                summary=summary_hint,
                raw_response=body,
                agent_stage="clarifying",
                follow_up_question=
                    "Which column contains the actual names for labels and which numeric column should be used for values?"
                ,
                client_request_id=request.client_request_id,
            )
    except Exception:
        # Be tolerant to any unexpected shapes and continue with normal flow
        pass
    # Log a confirmation that we produced a figure for traceability
    try:
        data_len = len(figure.data) if isinstance(figure.data, list) else 0
        logger.info("[openrouter] generated chart_type=%s traces=%d", chart_type, data_len)
    except Exception:
        pass

    summary = parsed.get("summary")
    raw_response = body if settings.project_name else None

    return GraphGenerationResponse(
        model=request.model,
        chart_type=chart_type,
        payload=figure,
        summary=summary,
        raw_response=body,
        client_request_id=request.client_request_id,
    )


def _normalize_plotly_payload(payload: Mapping[str, Any]) -> dict[str, Any]:
    """Ensure Plotly payload pieces are dictionaries/lists as expected."""
    normalized: dict[str, Any] = dict(payload)

    data = normalized.get("data")
    if isinstance(data, list):
        normalized["data"] = [trace for trace in data if isinstance(trace, Mapping)]
    else:
        normalized["data"] = []

    layout = normalized.get("layout")
    if not isinstance(layout, Mapping):
        normalized["layout"] = {}

    frames = normalized.get("frames")
    if isinstance(frames, list):
        normalized["frames"] = [frame for frame in frames if isinstance(frame, Mapping)]
    elif frames is not None:
        normalized["frames"] = []

    config = normalized.get("config")
    if config is not None and not isinstance(config, Mapping):
        normalized["config"] = {}

    return normalized


# --- Placeholder label detection utilities ---
PLACEHOLDER_REGEXES = [
    re.compile(r"^(?:vc\s*firm|firm|company|category|group)\s+[A-Z]{1,2}\b", re.IGNORECASE),
    re.compile(r"^(?:item|category|group|class|series|label)\s+\d+\b", re.IGNORECASE),
    re.compile(r"^(?:A|B|C|D|E|F|G|H|I|J|K|L)$"),
]


def _gather_labels_from_trace(trace: Mapping[str, Any]) -> list[str]:
    labels: list[str] = []
    for key in ("labels", "x", "y", "text"):
        vals = trace.get(key)
        if isinstance(vals, list):
            for v in vals:
                if isinstance(v, str):
                    labels.append(v.strip())
        elif isinstance(vals, str):
            labels.append(vals.strip())
    name = trace.get("name")
    if isinstance(name, str):
        labels.append(name.strip())
    return labels


def _extract_all_labels(fig: PlotlyFigure) -> list[str]:
    labels: list[str] = []
    for tr in fig.data or []:
        if isinstance(tr, Mapping):
            labels.extend(_gather_labels_from_trace(tr))
        elif isinstance(tr, dict):
            labels.extend(_gather_labels_from_trace(tr))
    return labels


def _is_placeholder_label(text: str) -> bool:
    t = text.strip()
    for rx in PLACEHOLDER_REGEXES:
        if rx.match(t):
            return True
    if "VC Firm" in t and re.search(r"\b[A-Z]\b", t):
        return True
    return False


def _has_placeholder_labels(fig: PlotlyFigure) -> bool:
    labels = _extract_all_labels(fig)
    if not labels:
        return False
    ph = [l for l in labels if _is_placeholder_label(l)]
    if not ph:
        return False
    ratio = len(ph) / max(len(labels), 1)
    return len(ph) >= 3 or ratio >= 0.5


def _placeholder_examples(fig: PlotlyFigure) -> list[str]:
    labels = _extract_all_labels(fig)
    examples = [l for l in labels if _is_placeholder_label(l)]
    seen: set[str] = set()
    out: list[str] = []
    for s in examples:
        if s not in seen:
            seen.add(s)
            out.append(s)
        if len(out) >= 3:
            break
    return out


async def list_models() -> list[ModelInfo]:
    headers = {
        "Authorization": f"Bearer {settings.openrouter_api_key}",
        "Accept": "application/json",
    }

    async with httpx.AsyncClient(base_url=settings.openrouter_base_url, timeout=30.0) as client:
        response = await client.get("/models", headers=headers)
        try:
            response.raise_for_status()
        except httpx.HTTPStatusError as exc:  # noqa: BLE001
            logger.exception("OpenRouter models request failed: %s", exc.response.text)
            raise OpenRouterError("Failed to list OpenRouter models") from exc

    payload = response.json()
    data = payload.get("data")
    if not isinstance(data, list):
        raise OpenRouterError("Unexpected OpenRouter models response")

    items: list[ModelInfo] = []
    for item in data:
        if not isinstance(item, dict):
            continue
        try:
            items.append(ModelInfo.model_validate(item))
        except Exception:  # noqa: BLE001
            # Be tolerant of partial/unknown fields
            items.append(ModelInfo(id=str(item.get("id", "unknown")), name=item.get("name")))
    return items
