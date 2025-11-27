from __future__ import annotations

import csv
import io
import json
import os
import re
import time
import uuid
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
import logging
from starlette.responses import JSONResponse

from app.core.auth import get_current_user
from app.schemas.auth import AuthenticatedUser
from app.schemas.attachment import AttachmentInfo, AttachmentUploadResponse, AttachmentListResponse, AttachmentPreviewResponse


router = APIRouter(prefix="/api/attachments", tags=["attachments"]) 
logger = logging.getLogger("uvicorn.error")


UPLOAD_ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "..", "storage", "uploads")


def _ensure_upload_dir(user_id: str) -> str:
    user_dir = os.path.abspath(os.path.join(UPLOAD_ROOT, user_id))
    os.makedirs(user_dir, exist_ok=True)
    return user_dir


def _safe_filename(name: str) -> str:
    name = os.path.basename(name)
    name = re.sub(r"[^A-Za-z0-9._-]", "_", name)
    # Prefix with epoch and uuid to avoid collisions
    return f"{int(time.time())}-{uuid.uuid4().hex}-{name}"


def _infer_csv_delimiter(sample: str) -> str:
    """Infer a robust CSV delimiter by scoring consistency of column counts.

    Strategy:
    - Try Python's Sniffer first; if it yields a multi-column parse on the sample, use it.
    - Otherwise, evaluate common delimiters by parsing the first ~50 lines and score each
      by (mode column count) * (consistency ratio). Prefer delimiters producing >=2 columns
      with high consistency across lines.
    - Fall back to comma.
    """
    # First attempt: csv.Sniffer
    try:
        dialect = csv.Sniffer().sniff(sample)
        delim = getattr(dialect, "delimiter", ",")
        # Validate sniffer result: ensure it yields >=2 columns consistently
        lines = [line for line in sample.splitlines() if line.strip()][:50]
        try:
            counts = []
            reader = csv.reader(io.StringIO("\n".join(lines)), delimiter=delim)
            for row in reader:
                if not row:
                    continue
                counts.append(len(row))
            if counts:
                mode = max(set(counts), key=counts.count)
                consistency = counts.count(mode) / max(len(counts), 1)
                if mode >= 2 and consistency >= 0.5:
                    return delim
        except Exception:
            pass
    except Exception:
        pass

    # Heuristic evaluation for common delimiters
    candidates = [",", "\t", ";", "|", "^"]
    lines = [line for line in sample.splitlines() if line.strip()][:50]
    best_delim = ","
    best_score = -1.0
    for cand in candidates:
        try:
            counts: list[int] = []
            reader = csv.reader(io.StringIO("\n".join(lines)), delimiter=cand)
            for row in reader:
                if not row:
                    continue
                counts.append(len(row))
            if not counts:
                continue
            mode = max(set(counts), key=counts.count)
            consistency = counts.count(mode) / max(len(counts), 1)
            score = float(mode) * consistency
            # Prefer multi-column results; break ties by higher score
            if (mode >= 2 and score > best_score) or (best_score < 0 and mode >= 2):
                best_score = score
                best_delim = cand
        except Exception:
            continue
    return best_delim


def _build_dataset_hints_from_csv(text: str, delimiter: str | None = None, max_rows: int = 5) -> dict[str, Any]:
    """Build dataset hints from CSV text with robust header detection.

    - Detect delimiter with sniffer if not provided.
    - Skip preface lines (intros, notes) and select the first row that matches the
      dominant multi-column width as the header.
    - Return header columns, total row count (matching target width), and sample rows
      mapped to the header.
    """
    sample_for_sniff = text[:2000]
    delim = delimiter or _infer_csv_delimiter(sample_for_sniff)

    # Read all rows once to determine dominant width and header index
    all_rows: list[list[str]] = []
    try:
        rdr = csv.reader(io.StringIO(text), delimiter=delim)
        for row in rdr:
            # Keep even empty rows to count structure; sanitize later
            all_rows.append([c for c in row])
    except Exception:
        all_rows = []

    # If we couldn't parse, fall back to DictReader defaults
    if not all_rows:
        dict_reader = csv.DictReader(io.StringIO(text), delimiter=delim)
        fields = dict_reader.fieldnames or []
        rows: list[dict[str, Any]] = []
        for i, row in enumerate(dict_reader):
            if i >= max_rows:
                break
            rows.append(row)
        # Compute total row count (excluding header)
        total_rows = 0
        try:
            raw_reader = csv.reader(io.StringIO(text), delimiter=delim)
            total_rows = max(sum(1 for _ in raw_reader) - 1, 0)
        except Exception:
            total_rows = len(rows)
        schema = {k: "unknown" for k in fields}
        return {
            "format": "csv",
            "delimiter": delim,
            "schema": schema,
            "columns": fields,
            "column_count": len(fields),
            "row_count": total_rows,
            "sample_rows": rows,
        }

    # Determine counts per row and pick dominant width (excluding width=1 when possible)
    counts = [len(r) for r in all_rows if r]
    target_width = 0
    header_idx = 0
    if counts:
        # Compute mode of widths; prefer >=2
        unique = sorted(set(counts))
        mode = max(unique, key=lambda w: counts.count(w))
        multi_counts = [w for w in unique if w >= 2]
        mode_multi = max(multi_counts, key=lambda w: counts.count(w)) if multi_counts else None
        target_width = mode_multi or mode
        # Find earliest row matching target width
        for idx, r in enumerate(all_rows):
            if len(r) == target_width:
                header_idx = idx
                break

    # If target width is still 0, treat as single-column
    if target_width <= 0:
        target_width = len(all_rows[0]) if all_rows else 0

    # Select header row and subsequent rows matching the width
    header = all_rows[header_idx] if all_rows else []
    # Trim whitespace in header cells
    header = [str(c).strip() for c in header]
    # Ensure header uniqueness by de-duping empty names
    fixed_header: list[str] = []
    seen: set[str] = set()
    for i, h in enumerate(header):
        name = h or f"column_{i+1}"
        if name in seen:
            name = f"{name}_{i+1}"
        fixed_header.append(name)
        seen.add(name)

    # Map subsequent rows with the same width to dicts
    sample_dicts: list[dict[str, Any]] = []
    total_rows = 0
    for r in all_rows[header_idx + 1 :]:
        if len(r) != target_width:
            # Skip structural lines that don't match table width
            continue
        total_rows += 1
        if len(sample_dicts) < max_rows:
            record: dict[str, Any] = {}
            for idx, col in enumerate(fixed_header):
                record[col] = r[idx] if idx < len(r) else ""
            sample_dicts.append(record)

    schema = {k: "unknown" for k in fixed_header}
    return {
        "format": "csv",
        "delimiter": delim,
        "schema": schema,
        "columns": fixed_header,
        "column_count": len(fixed_header),
        "row_count": total_rows,
        "sample_rows": sample_dicts,
    }


def _build_dataset_hints_from_json(text: str, max_rows: int = 5) -> dict[str, Any] | None:
    try:
        data = json.loads(text)
    except Exception:
        return None
    rows: list[dict[str, Any]] = []
    if isinstance(data, list):
        for item in data[:max_rows]:
            if isinstance(item, dict):
                rows.append(item)
            else:
                rows.append({"value": item})
        keys = set()
        for r in rows:
            keys.update(r.keys())
        schema = {k: "unknown" for k in sorted(keys)}
        return {"format": "json", "schema": schema, "sample_rows": rows}
    if isinstance(data, dict):
        # If dict of arrays or values, flatten first max_rows
        for key, value in list(data.items())[:max_rows]:
            rows.append({key: value})
        keys = set()
        for r in rows:
            keys.update(r.keys())
        schema = {k: "unknown" for k in sorted(keys)}
        return {"format": "json", "schema": schema, "sample_rows": rows}
    return None


@router.post("/upload", response_model=AttachmentUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_attachment(
    file: UploadFile = File(...),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> AttachmentUploadResponse:
    if not file.filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing filename")

    user_dir = _ensure_upload_dir(current_user.id)
    safe_name = _safe_filename(file.filename)
    dest_path = os.path.join(user_dir, safe_name)

    try:
        content = await file.read()
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Failed to read upload: {exc}") from exc

    try:
        with open(dest_path, "wb") as f:
            f.write(content)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Failed to save upload: {exc}") from exc

    # Build a public URL served via /uploads
    public_url = f"/uploads/{current_user.id}/{safe_name}"
    info = AttachmentInfo(
        name=file.filename,
        content_type=file.content_type,
        size=len(content),
        url=public_url,
        metadata=None,
    )

    text_sample: str | None = None
    dataset_hints: dict[str, Any] | None = None

    # Try parsing dataset hints for supported types
    try:
        if (file.content_type or "").lower() in {"text/csv", "application/csv", "text/tab-separated-values"} or file.filename.lower().endswith((".csv", ".tsv")):
            text_sample = content.decode("utf-8", errors="replace")
            dataset_hints = _build_dataset_hints_from_csv(text_sample)
            info.metadata = {"inferred_delimiter": dataset_hints.get("delimiter")}
        elif (file.content_type or "").lower() in {"application/json", "text/json"} or file.filename.lower().endswith(".json"):
            text_sample = content.decode("utf-8", errors="replace")
            dataset_hints = _build_dataset_hints_from_json(text_sample)
        elif (file.content_type or "").lower().startswith("text/") or file.filename.lower().endswith(".txt"):
            text_sample = content.decode("utf-8", errors="replace")
            # Attempt CSV first, fall back to raw lines
            try:
                dataset_hints = _build_dataset_hints_from_csv(text_sample)
            except Exception:
                lines = [line for line in text_sample.splitlines()[:5] if line.strip()]
                dataset_hints = {"format": "text", "sample_lines": lines}
    except Exception:
        dataset_hints = None

    # Log a brief summary confirming the backend parsed hints for the uploaded document
    try:
        keys = list(dataset_hints.keys()) if isinstance(dataset_hints, dict) else []
        rows = dataset_hints.get("sample_rows") if isinstance(dataset_hints, dict) else None
        schema = dataset_hints.get("schema") if isinstance(dataset_hints, dict) else None
        delimiter = dataset_hints.get("delimiter") if isinstance(dataset_hints, dict) else None
        row_count_total = dataset_hints.get("row_count") if isinstance(dataset_hints, dict) else None
        col_count_total = dataset_hints.get("column_count") if isinstance(dataset_hints, dict) else None
        logger.info(
            "[attachments] user=%s file=%s content_type=%s delimiter=%s dataset_hints keys=%s sample_rows=%d row_count=%s col_count=%s",
            current_user.id,
            file.filename,
            file.content_type,
            delimiter,
            keys,
            len(rows) if isinstance(rows, list) else 0,
            row_count_total if isinstance(row_count_total, int) else "unknown",
            col_count_total if isinstance(col_count_total, int) else (len(schema.keys()) if isinstance(schema, dict) else "unknown"),
        )
    except Exception:
        logger.info("[attachments] user=%s file=%s dataset_hints not available", current_user.id, file.filename)

    return AttachmentUploadResponse(attachment=info, dataset_hints=dataset_hints)


@router.get("/list", response_model=AttachmentListResponse)
async def list_attachments(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> AttachmentListResponse:
    """List files saved for the current user under `/uploads`.

    This helps verify whether a document was actually persisted by the backend.
    """
    user_dir = _ensure_upload_dir(current_user.id)
    items: list[AttachmentInfo] = []

    try:
        for name in sorted(os.listdir(user_dir)):
            path = os.path.join(user_dir, name)
            if not os.path.isfile(path):
                continue
            size = os.path.getsize(path)
            items.append(
                AttachmentInfo(
                    name=name,
                    content_type=None,
                    size=size,
                    url=f"/uploads/{current_user.id}/{name}",
                    metadata=None,
                )
            )
    except Exception as exc:  # noqa: BLE001
        logger.warning("[attachments_list] user=%s error listing files: %s", current_user.id, exc)

    return AttachmentListResponse(items=items)


@router.get("/preview", response_model=AttachmentPreviewResponse)
async def preview_attachment(
    name: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> AttachmentPreviewResponse:
    """Preview a stored attachment by file name for the current user.

    Returns detected columns, delimiter, counts, and first sample rows.
    Useful for verifying backend extraction for CSVs and Sheets.
    """
    if not name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing attachment name")

    user_dir = _ensure_upload_dir(current_user.id)
    path = os.path.join(user_dir, os.path.basename(name))
    if not os.path.isfile(path):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attachment not found")

    try:
        with open(path, "rb") as f:
            content = f.read()
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Failed to read attachment: {exc}") from exc

    text = None
    try:
        text = content.decode("utf-8", errors="replace")
    except Exception:
        text = None

    dataset_hints: dict[str, Any] | None = None
    if text is not None and (name.lower().endswith((".csv", ".tsv"))):
        # For TSV force delimiter to tab to avoid misdetection
        delim = "\t" if name.lower().endswith(".tsv") else None
        dataset_hints = _build_dataset_hints_from_csv(text, delimiter=delim)
    elif text is not None and name.lower().endswith(".json"):
        dataset_hints = _build_dataset_hints_from_json(text)

    if not isinstance(dataset_hints, dict):
        # Fallback: return minimal info
        return AttachmentPreviewResponse(
            name=name,
            url=f"/uploads/{current_user.id}/{name}",
            delimiter=None,
            columns=[],
            column_count=0,
            row_count=0,
            sample_rows=[],
        )

    columns = dataset_hints.get("columns") or []
    schema = dataset_hints.get("schema") or {}
    col_count = dataset_hints.get("column_count")
    if not isinstance(col_count, int):
        col_count = len(columns) if isinstance(columns, list) else (len(schema.keys()) if isinstance(schema, dict) else 0)
    row_count = dataset_hints.get("row_count") or 0
    sample_rows = dataset_hints.get("sample_rows") or []
    delimiter = dataset_hints.get("delimiter")

    # Log a concise preview for backend verification
    try:
        logger.info(
            "[attachments_preview] user=%s name=%s delimiter=%s cols=%d rows=%d sample_preview=%s",
            current_user.id,
            name,
            delimiter,
            col_count,
            row_count,
            json.dumps(sample_rows[:3]),
        )
    except Exception:
        pass

    return AttachmentPreviewResponse(
        name=name,
        url=f"/uploads/{current_user.id}/{name}",
        delimiter=delimiter if isinstance(delimiter, str) else None,
        columns=columns if isinstance(columns, list) else list(schema.keys()),
        column_count=col_count,
        row_count=row_count if isinstance(row_count, int) else 0,
        sample_rows=sample_rows if isinstance(sample_rows, list) else [],
    )