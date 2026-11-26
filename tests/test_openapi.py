from __future__ import annotations

import json
from pathlib import Path

from api.main import app

ROOT = Path(__file__).resolve().parents[1]


def test_openapi_schema_is_frozen() -> None:
    frozen = json.loads((ROOT / "docs" / "openapi.json").read_text(encoding="utf-8"))
    assert app.openapi() == frozen
    paths = frozen["paths"]
    for path in (
        "/api/run",
        "/api/defaults/{preset}",
        "/api/sources",
        "/api/backtest",
        "/api/methods",
        "/api/health",
    ):
        assert path in paths
