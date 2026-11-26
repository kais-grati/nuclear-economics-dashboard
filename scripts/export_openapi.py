#!/usr/bin/env python3
"""Write the frozen OpenAPI schema for the v1 contract."""

from __future__ import annotations

import json
from pathlib import Path

from api.main import app

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "docs" / "openapi.json"


def main() -> None:
    schema = app.openapi()
    TARGET.write_text(json.dumps(schema, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Wrote {TARGET}")


if __name__ == "__main__":
    main()
