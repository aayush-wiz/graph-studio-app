from __future__ import annotations

import json
from typing import Any

from app.schemas.graph import AnimationPreset
from app.services.supabase_client import get_supabase_client
from app.utils.concurrency import run_blocking

DEFAULT_PRESETS: list[dict[str, Any]] = [
    {
        "id": "pulse",
        "name": "Pulse",
        "description": "Emphasize data points with a rhythmic scale and opacity animation.",
        "category": "emphasis",
        "properties": {
            "duration": 2000,
            "easing": "easeInOut",
            "keyframes": [
                {"scale": 1.0, "opacity": 0.6},
                {"scale": 1.1, "opacity": 1.0},
                {"scale": 1.0, "opacity": 0.6},
            ],
        },
    },
    {
        "id": "sweep",
        "name": "Sweep",
        "description": "Reveal chart elements with a sweeping translation animation.",
        "category": "entrance",
        "properties": {
            "duration": 1500,
            "easing": "easeOut",
            "direction": "x",
            "offset": 120,
        },
    },
    {
        "id": "heatwave",
        "name": "Heatwave",
        "description": "Animate heatmap intensity with cyclical color amplification.",
        "category": "loop",
        "properties": {
            "duration": 3000,
            "easing": "linear",
            "colorCycle": [0.8, 1.2],
        },
    },
]


class AnimationRepositoryError(RuntimeError):
    pass


class AnimationPresetNotFound(AnimationRepositoryError):
    pass


class AnimationRepository:
    def __init__(self) -> None:
        self._client = get_supabase_client()

    async def list_presets(self, user_id: str | None = None) -> list[AnimationPreset]:
        try:
            query = self._client.table("animation_presets").select("*")
            if user_id:
                query = query.or_(f"user_id.eq.{user_id},user_id.is.null")
            else:
                query = query.is_("user_id", "null")

            response = await run_blocking(lambda: query.execute())
            rows = response.data or []
            if rows:
                return [AnimationPreset.model_validate(self._normalize_row(row)) for row in rows]
        except Exception:  # noqa: BLE001
            # Fall back to defaults if the Supabase table is not ready yet.
            pass

        return [AnimationPreset.model_validate(item) for item in DEFAULT_PRESETS]

    async def create_preset(self, user_id: str, preset: AnimationPreset) -> AnimationPreset:
        # Exclude None so DB defaults (like id) are applied
        record = {
            **preset.model_dump(mode="json", exclude_none=True),
            "user_id": user_id,
        }
        response = await run_blocking(
            lambda: self._client.table("animation_presets").insert(record).select("*").execute()
        )
        rows = response.data or []
        if not rows:
            raise AnimationRepositoryError("Failed to create animation preset")
        return AnimationPreset.model_validate(self._normalize_row(rows[0]))

    async def delete_preset(self, user_id: str, preset_id: str) -> None:
        response = await run_blocking(
            lambda: self._client.table("animation_presets")
            .delete()
            .eq("user_id", user_id)
            .eq("id", preset_id)
            .select("id")
            .execute()
        )
        rows = response.data or []
        if not rows:
            raise AnimationPresetNotFound(f"Preset {preset_id} not found")

    @staticmethod
    def _normalize_row(row: dict[str, Any]) -> dict[str, Any]:
        if "properties" in row and isinstance(row["properties"], str):
            row["properties"] = json.loads(row["properties"])
        return row
