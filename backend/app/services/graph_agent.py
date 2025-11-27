from __future__ import annotations

import csv
import json
import logging
import os
import re
from typing import Any, Iterable

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_openai import ChatOpenAI

from app.core.settings import settings
from app.schemas.graph import GraphGenerationRequest, GraphGenerationResponse
from app.services.openrouter import generate_graph_from_model
from app.services.stream_manager import stream_manager

logger = logging.getLogger("uvicorn.error")

CLARIFICATION_PROMPT = (
    "You are the Graph Studio orchestration agent. "
    "Review the entire conversation, ask clarifying questions when necessary, and only move forward "
    "with chart generation when you have concrete instructions. "
    "Be concise, focus on the visualization requirements, and never invent data that the user did not supply. "
    "MANDATORY: Before choosing 'generate', verify that the provided 'dataset_hints' contains enough information to build the chart WITHOUT using placeholder labels or fabricated values. "
    "If the user requested filters or subsets that the 'sample_rows' do not clearly cover (e.g., 'less than 20M'), choose 'clarify'. Ask a precise question: confirm the exact label column (e.g., 'Firm', 'Fund', 'Company'), the numeric column (e.g., 'Amount Raised'), and any filter bounds. "
    "Do NOT proceed to 'generate' if you cannot produce real labels and values from 'dataset_hints'."
)


class GraphAgentError(RuntimeError):
    """Raised when the orchestration agent fails."""


def _extract_json_block(text: str) -> str:
    """Extract the JSON object from an LLM response that may include prose and fences."""
    stripped = text.strip()
    if stripped.startswith("```"):
        stripped = re.sub(r"^```(?:json)?\s*", "", stripped, flags=re.IGNORECASE)
        stripped = re.sub(r"```$", "", stripped).strip()
        return stripped
    fenced = re.search(r"```(?:json)?\s*([\s\S]+?)```", stripped, flags=re.IGNORECASE)
    if fenced:
        return fenced.group(1).strip()
    brace_index = stripped.find("{")
    if brace_index >= 0:
        return stripped[brace_index:].strip()
    return stripped


# --- Dataset helpers ---------------------------------------------------------

_LABEL_HINTS = [
    "label",
    "name",
    "fund",
    "firm",
    "company",
    "title",
]

_VALUE_HINTS = [
    "amount",
    "raised",
    "funding",
    "value",
    "$",
    "usd",
]


def _choose_column(columns: Iterable[str], candidates: list[str]) -> str | None:
    cols = [c.strip() for c in columns or []]
    if not cols:
        return None
    # exact match first
    for cand in candidates:
        for c in cols:
            if c.lower() == cand.lower():
                return c
    # substring match next
    for cand in candidates:
        for c in cols:
            if cand.lower() in c.lower():
                return c
    # fallback: first non-empty string
    for c in cols:
        if c:
            return c
    return None


def _parse_threshold(instructions: str) -> tuple[str | None, float | None]:
    """Parse simple numeric threshold and comparator from instructions.

    Returns (op, value) where op in {"<", "<=", ">", ">="} or None.
    Values are normalized to millions when phrases like 'M', 'million' appear.
    """
    text = (instructions or "").lower()
    # detect comparator words/symbols
    op: str | None = None
    if re.search(r"\b(less th[ae]n|below|under)\b|<", text):
        op = "<"
    elif re.search(r"\b(less than or equal|at most)\b|<=", text):
        op = "<="
    elif re.search(r"\b(more than|above|over)\b|>", text):
        op = ">"
    elif re.search(r"\b(greater than or equal|at least)\b|>=", text):
        op = ">="

    # find number and unit
    m = re.search(r"([0-9][0-9,\.]*)\s*(m|million|mm)?", text)
    if not m:
        return (op, None)
    raw = m.group(1)
    unit = (m.group(2) or "").lower()
    try:
        value = float(raw.replace(",", ""))
    except Exception:
        return (op, None)
    # normalize to millions
    if unit in {"m", "million", "mm"}:
        return (op, value)
    # look for $M USD style hints
    if "$m" in text or " m usd" in text or " million usd" in text:
        return (op, value)
    return (op, value)


def _to_float(value: str) -> float | None:
    s = str(value or "").strip()
    if not s:
        return None
    # remove currency and non-numeric chars except dot
    s = re.sub(r"[^0-9\.\-]", "", s)
    if not s:
        return None
    try:
        return float(s)
    except Exception:
        return None


def _load_filtered_rows(path: str, label_col: str, value_col: str, op: str | None, threshold: float | None) -> list[dict[str, Any]]:
    """Load rows from CSV and optionally apply a numeric threshold filter.

    Robust to spreadsheets where the header is not on the first line.
    Detects the header row by locating a row that contains both the chosen
    `label_col` and `value_col`, then reads subsequent rows matching that width.

    Returns a list of {label: <str>, value: <float>} dicts.
    """
    results: list[dict[str, Any]] = []
    if not path or not os.path.exists(path):
        return results
    try:
        with open(path, newline="", encoding="utf-8") as f:
            reader = csv.reader(f)
            header: list[str] | None = None
            width: int = 0
            after_header = False
            for raw in reader:
                row = [str(c or "").strip() for c in raw]
                if not row:
                    continue
                if not after_header:
                    # Find the true header row by presence of target columns
                    if (label_col in row) and (value_col in row):
                        header = row
                        width = len(header)
                        after_header = True
                    # Keep scanning until header found
                    continue
                # Only consider rows that match header width
                if width and len(row) == width and header is not None:
                    record = {header[i]: (row[i] if i < len(row) else "") for i in range(width)}
                    label = (record.get(label_col) or "").strip()
                    value = _to_float(record.get(value_col))
                    if not label or value is None:
                        continue
                    include = True
                    if threshold is not None and op:
                        if op == "<":
                            include = value < threshold
                        elif op == "<=":
                            include = value <= threshold
                        elif op == ">":
                            include = value > threshold
                        elif op == ">=":
                            include = value >= threshold
                    if include:
                        results.append({"label": label, "value": value})
    except Exception as exc:  # noqa: BLE001
        logger.info("[graph_agent:data:error] path=%s err=%s", path, str(exc))
    return results


def _enrich_hints_with_full_data(instructions: str | None, hints: dict[str, Any] | None) -> dict[str, Any] | None:
    """If a session CSV is available, derive filtered rows based on instructions.

    Adds keys: 'labels_column', 'values_column', 'filtered_rows', 'filtered_row_count'.
    """
    if not isinstance(hints, dict) or not hints:
        return hints
    path = hints.get("dataset_tmp_path") or hints.get("dataset_path")
    columns = hints.get("columns") or []
    label_col = _choose_column(columns, _LABEL_HINTS) or "label"
    value_col = _choose_column(columns, _VALUE_HINTS) or "value"
    op, threshold = _parse_threshold(instructions or "")
    rows = _load_filtered_rows(path, label_col, value_col, op, threshold)
    if rows:
        enriched = {**hints}
        enriched["labels_column"] = label_col
        enriched["values_column"] = value_col
        enriched["filtered_rows"] = rows
        enriched["filtered_row_count"] = len(rows)
        enriched["filter_applied"] = {"op": op, "threshold_millions": threshold} if threshold is not None else None
        logger.info(
            "[graph_agent:data] path=%s label_col=%s value_col=%s op=%s threshold=%s rows=%d",
            path,
            label_col,
            value_col,
            op,
            threshold,
            len(rows),
        )
        return enriched
    return hints


def _to_chat_history(history: list[dict[str, str]] | None) -> list[BaseMessage]:
    if not history:
        return []
    turns: list[BaseMessage] = []
    for turn in history:
        content = (turn.get("content") or "").strip()
        if not content:
            continue
        role = (turn.get("role") or "user").lower()
        if role == "assistant":
            turns.append(AIMessage(content=content))
        elif role == "system":
            turns.append(SystemMessage(content=content))
        else:
            turns.append(HumanMessage(content=content))
    return turns


async def run_graph_chat_agent(request: GraphGenerationRequest, *, stream_user_id: str | None = None) -> GraphGenerationResponse:
    """Coordinate clarification and graph generation using a structured LangChain prompt."""
    system_prompt = CLARIFICATION_PROMPT
    if request.system_prompt:
        system_prompt = f"{system_prompt}\n\nDomain specific context:\n{request.system_prompt}"

    format_instructions = (
        "Respond ONLY with valid JSON matching this schema:\n"
        "{\n"
        '  "action": "clarify" | "generate",\n'
        '  "question": string | null,\n'
        '  "instructions": string | null,\n'
        '  "chart_type": string | null,\n'
        '  "dataset_hints": object | null\n'
        "}\n"
        "When action is 'clarify', 'question' must be a short follow-up question and 'instructions' must be null.\n"
        "When action is 'generate', 'instructions' must contain the finalized visualization requirements.\n"
        "For 'chart_type', use appropriate Highcharts type names such as: 'line', 'spline', 'area', 'areaspline', 'bar', 'column', 'pie', 'scatter', "
        "'bubble', 'packedbubble', 'boxplot', 'errorbar', 'waterfall', 'funnel', 'pyramid', 'histogram', 'bellcurve', "
        "'candlestick', 'ohlc', 'gauge', 'solidgauge', 'treemap', 'sunburst', 'sankey', 'networkgraph', 'dependencywheel', "
        "'organization', 'timeline', 'xrange', 'streamgraph', 'vector', or other supported types based on the visualization needs."
    )

    prompt = ChatPromptTemplate.from_messages(
        [
            ("system", "{system_prompt}\n\n{format_instructions}"),
            MessagesPlaceholder(variable_name="chat_history"),
            ("human", "{input}"),
        ]
    )

    llm = ChatOpenAI(
        model=request.model,
        temperature=request.temperature or 0.2,
        api_key=settings.openrouter_api_key,
        base_url=settings.openrouter_base_url,
        default_headers={
            "HTTP-Referer": "https://graph-studio.local",
            "X-Title": settings.project_name,
        },
    )

    chain = prompt | llm

    async def emit_event(event_type: str, **payload: Any) -> None:
        if not (stream_user_id and request.stream_channel):
            return
        message = {
            "type": event_type,
            "channel": request.stream_channel,
            "client_request_id": request.client_request_id,
            "payload": payload,
        }
        await stream_manager.publish(stream_user_id, request.stream_channel, message)

    try:
        # If dataset hints are present, enrich them with full dataset rows (when available)
        # BEFORE the decision stage, so the agent doesn't assume only sample rows exist.
        dataset_context = None
        local_hints = _enrich_hints_with_full_data(request.prompt, request.dataset_hints)
        try:
            if local_hints is not None:
                dataset_context = json.dumps(local_hints)
        except Exception:
            dataset_context = None

        # Emit a concise log confirming dataset hints are considered at the decision stage
        try:
            if dataset_context:
                parsed = json.loads(dataset_context)
                keys = list(parsed.keys()) if isinstance(parsed, dict) else []
                sample_rows = parsed.get("sample_rows") if isinstance(parsed, dict) else None
                filtered_rows = parsed.get("filtered_rows") if isinstance(parsed, dict) else None
                schema = parsed.get("schema") if isinstance(parsed, dict) else None
                logger.info(
                    "[graph_agent] decision stage sees dataset_hints keys=%s sample_rows=%d filtered_rows=%d cols=%d",
                    keys,
                    len(sample_rows) if isinstance(sample_rows, list) else 0,
                    len(filtered_rows) if isinstance(filtered_rows, list) else 0,
                    len(schema.keys()) if isinstance(schema, dict) else 0,
                )
        except Exception:
            logger.info("[graph_agent] dataset_hints present but could not summarize for decision stage")

        input_text = (
            request.prompt
            if not dataset_context
            else f"{request.prompt}\n\nDataset hints provided by user:\n{dataset_context}"
        )

        response_msg = await chain.ainvoke(
            {
                "system_prompt": system_prompt,
                "format_instructions": format_instructions,
                "chat_history": _to_chat_history(request.history),
                "input": input_text,
            }
        )
    except Exception as exc:  # noqa: BLE001
        logger.exception("Graph chat agent failed: %s", exc)
        raise GraphAgentError("Graph chat agent failed to process the request") from exc

    decision_text = _extract_json_block(getattr(response_msg, "content", None) or str(response_msg))
    try:
        decision_data: dict[str, Any] = json.loads(decision_text)
    except json.JSONDecodeError:
        logger.warning("Graph chat agent returned non-JSON output, defaulting to clarify: %s", decision_text)
        decision_data = {
            "action": "clarify",
            "question": decision_text,
            "instructions": None,
            "chart_type": None,
            "dataset_hints": None,
        }

    action = (decision_data.get("action") or "").lower()
    question = decision_data.get("question")
    instructions = decision_data.get("instructions")
    chart_type = decision_data.get("chart_type") or request.chart_type
    dataset_hints = decision_data.get("dataset_hints") or local_hints or request.dataset_hints

    if action == "generate" and instructions:
        await emit_event("status", stage="generating", message="Generating visualization")
        history_records = list(request.history or [])
        history_records.append({"role": "user", "content": request.prompt})

        # If we have a session dataset, enrich hints with real rows so the model
        # can build charts from actual data instead of tiny samples.
        dataset_hints = _enrich_hints_with_full_data(instructions, dataset_hints)

        graph_request = GraphGenerationRequest(
            model=request.model,
            prompt=instructions,
            temperature=request.temperature,
            chart_type=chart_type,
            system_prompt=request.system_prompt,
            dataset_hints=dataset_hints,
            history=history_records,
            stream_channel=request.stream_channel,
            client_request_id=request.client_request_id,
        )
        try:
            hints = graph_request.dataset_hints or {}
            keys = list(hints.keys()) if isinstance(hints, dict) else []
            rows = hints.get("sample_rows") if isinstance(hints, dict) else None
            schema = hints.get("schema") if isinstance(hints, dict) else None
            logger.info(
                "[graph_agent] forwarding to model chart_type=%s dataset_hints keys=%s rows=%d cols=%d",
                graph_request.chart_type,
                keys,
                len(rows) if isinstance(rows, list) else 0,
                len(schema.keys()) if isinstance(schema, dict) else 0,
            )
        except Exception:
            pass
        generated = await generate_graph_from_model(graph_request)
        summary = generated.summary or "Generated a visualization draft."
        response = GraphGenerationResponse(
            model=generated.model,
            chart_type=generated.chart_type,
            payload=generated.payload,
            summary=summary,
            raw_response=generated.raw_response,
            agent_stage="graph_generated",
            client_request_id=request.client_request_id,
        )
        await emit_event(
            "response",
            response=response.model_dump(mode="json"),
        )
        return response

    follow_up = question or instructions or "Could you clarify what data or chart you need?"
    response = GraphGenerationResponse(
        model=request.model,
        chart_type=None,
        payload=None,
        summary=follow_up,
        raw_response=None,
        agent_stage="clarifying",
        follow_up_question=follow_up,
        client_request_id=request.client_request_id,
    )
    await emit_event("response", response=response.model_dump(mode="json"))
    return response
