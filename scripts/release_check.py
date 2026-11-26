#!/usr/bin/env python3
"""Release gate. Fails closed on placeholders, missing provenance or absent back-test."""

from __future__ import annotations

import csv
import json
import sys
from pathlib import Path
from typing import Any

import yaml
from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from api.data import DataLoadError, load_data  # noqa: E402


def fail(errors: list[str], message: str) -> None:
    errors.append(message)


def walk_parameters(value: Any, path: str = "model"):
    if type(value).__name__ in {"Parameter", "SpendProfile"}:
        yield path, value
        return
    if isinstance(value, list):
        for index, item in enumerate(value):
            yield from walk_parameters(item, f"{path}[{index}]")
        return
    if hasattr(type(value), "model_fields"):
        for field_name in type(value).model_fields:
            yield from walk_parameters(getattr(value, field_name), f"{path}.{field_name}")


def validate_csv_schema(errors: list[str], csv_path: Path, schema_name: str) -> None:
    schema_path = ROOT / "data" / "schema" / schema_name
    if not schema_path.exists():
        return
    with schema_path.open("r", encoding="utf-8") as handle:
        schema = yaml.safe_load(handle)
    Draft202012Validator.check_schema(schema)
    validator = Draft202012Validator(schema)
    with csv_path.open("r", encoding="utf-8", newline="") as handle:
        rows = list(csv.DictReader(handle))

    def coerce(row: dict[str, str]) -> dict[str, Any]:
        out: dict[str, Any] = {}
        for key, raw in row.items():
            if key not in schema.get("properties", {}):
                continue
            spec = schema["properties"][key]
            declared = spec.get("type")
            types = declared if isinstance(declared, list) else [declared]
            if raw == "":
                if "null" in types or key not in schema.get("required", []):
                    out[key] = None
                else:
                    out[key] = raw
                continue
            if "integer" in types:
                try:
                    out[key] = int(float(raw))
                except ValueError:
                    out[key] = raw
            elif "number" in types:
                try:
                    out[key] = float(raw)
                except ValueError:
                    out[key] = raw
            elif "boolean" in types:
                out[key] = raw.strip().lower() == "true"
            else:
                out[key] = raw
        return out

    for index, row in enumerate(rows, start=2):
        for error in sorted(validator.iter_errors(coerce(row)), key=lambda item: list(item.path)):
            fail(
                errors,
                f"{schema_name} row {index}: {'/'.join(str(p) for p in error.path)}: {error.message}",
            )


def validate_schema(errors: list[str], data: dict[str, Any], schema_name: str) -> None:
    schema_path = ROOT / "data" / "schema" / schema_name
    if not schema_path.exists():
        return
    with schema_path.open("r", encoding="utf-8") as handle:
        schema = yaml.safe_load(handle)
    Draft202012Validator.check_schema(schema)
    validator = Draft202012Validator(schema)
    for error in sorted(validator.iter_errors(data), key=lambda item: list(item.path)):
        fail(errors, f"{schema_name}: {'/'.join(str(p) for p in error.path)}: {error.message}")


def main() -> int:
    errors: list[str] = []
    try:
        bundle = load_data(str(ROOT / "data"))
    except DataLoadError as exc:
        print(f"FAIL: {exc}")
        return 1

    placeholders: list[str] = []
    unsourced: list[str] = []
    for path, parameter in walk_parameters(bundle):
        if getattr(parameter, "status", "sourced") == "placeholder":
            placeholders.append(path)
        if not getattr(parameter, "source", None) or not getattr(parameter, "source_date", None):
            unsourced.append(path)
    if placeholders:
        fail(errors, f"{len(placeholders)} placeholder parameter(s): {', '.join(placeholders[:8])}")
    if unsourced:
        fail(errors, f"{len(unsourced)} parameter(s) missing source/date: {', '.join(unsourced[:8])}")

    projects_path = ROOT / "data" / "projects.csv"
    if not projects_path.exists():
        fail(errors, "data/projects.csv is missing")
    else:
        with projects_path.open("r", encoding="utf-8", newline="") as handle:
            rows = list(csv.DictReader(handle))
        if len(rows) < 15:
            fail(errors, f"reference-class dataset has {len(rows)} rows; minimum is 15")
        required = {
            "project_id",
            "name",
            "country",
            "reactor_type",
            "source_url",
            "source_date",
            "quality_flag",
            "normalized_cost_2026EUR_per_kW",
            "actual_duration_years",
        }
        missing = required - set(rows[0].keys() if rows else [])
        if missing:
            fail(errors, f"projects.csv missing columns: {sorted(missing)}")
        for index, row in enumerate(rows, start=2):
            for key in ("source_url", "source_date", "quality_flag"):
                if not row.get(key):
                    fail(errors, f"projects.csv row {index} missing {key}")
        eligible = 0
        for row in rows:
            eligible_value = str(row.get("fit_eligible", "")).strip().lower()
            if eligible_value in {"false", "0", "no"}:
                continue
            if (
                str(row.get("quality_flag", "")).upper() in {"A", "B"}
                and str(row.get("cost_basis", "overnight")).lower() != "total_with_idc"
            ):
                eligible += 1
        if eligible < 8:
            fail(errors, f"only {eligible} fit-eligible projects; minimum is 8")

    for filename in ("parameters.yaml", "price_scenarios.yaml"):
        path = ROOT / "data" / filename
        if not path.exists():
            fail(errors, f"data/{filename} is missing")
            continue
        with path.open("r", encoding="utf-8") as handle:
            payload = yaml.safe_load(handle)
        # YAML parses ISO dates into date objects; JSON Schema validates the
        # serialised contract, so compare like with like.
        payload = json.loads(json.dumps(payload, default=str))
        validate_schema(errors, payload, filename.replace(".yaml", ".schema.json"))

    validate_csv_schema(errors, ROOT / "data" / "projects.csv", "projects.schema.json")
    validate_csv_schema(errors, ROOT / "data" / "sites.csv", "sites.schema.json")
    fits_path = ROOT / "data" / "fits.json"
    if fits_path.exists():
        with fits_path.open("r", encoding="utf-8") as handle:
            validate_schema(errors, json.load(handle), "fits.schema.json")

    if not (ROOT / "data" / "SOURCES.md").exists():
        fail(errors, "data/SOURCES.md source registry is missing")
    if not (ROOT / "data" / "fits.json").exists():
        fail(errors, "data/fits.json reference-class fit artefact is missing")

    backtest = ROOT / "backtest" / "results.json"
    if not backtest.exists():
        fail(errors, "backtest/results.json is absent; credibility tab has no back-test")
    else:
        with backtest.open("r", encoding="utf-8") as handle:
            payload = json.load(handle)
        if not payload.get("projects"):
            fail(errors, "backtest/results.json contains no scored projects")
        if payload.get("data_version") != bundle.data_version:
            fail(errors, "back-test data_version does not match the release data")

    changelog = ROOT / "docs" / "changelog.md"
    if not changelog.exists():
        fail(errors, "docs/changelog.md is missing")
    else:
        text = changelog.read_text(encoding="utf-8")
        if bundle.data_version not in text:
            fail(errors, f"data version {bundle.data_version} is not in the changelog")

    if errors:
        print("RELEASE BLOCKED")
        for error in errors:
            print(f" - {error}")
        return 1
    print(f"RELEASE OK — data {bundle.data_version}, engine release gate passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
