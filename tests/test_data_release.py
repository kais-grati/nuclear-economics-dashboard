from __future__ import annotations

import csv
import json
from pathlib import Path

import pytest

from api.data import DataLoadError, load_data, source_registry
from engine.models import DataStatus, Tag

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"


@pytest.fixture(scope="module")
def bundle():
    try:
        return load_data(str(DATA))
    except DataLoadError as exc:
        pytest.skip(f"release data not available yet: {exc}")


def _walk_parameters(value: object, path: str = "model"):
    if type(value).__name__ in {"Parameter", "SpendProfile"}:
        yield path, value
        return
    if isinstance(value, list):
        for index, item in enumerate(value):
            yield from _walk_parameters(item, f"{path}[{index}]")
        return
    if hasattr(type(value), "model_fields"):
        for field_name in type(value).model_fields:
            yield from _walk_parameters(getattr(value, field_name), f"{path}.{field_name}")


def test_data_bundle_contract(bundle) -> None:
    assert bundle.data_version == "2026.11.1"
    assert len(bundle.technologies) == 3
    assert len(bundle.financings) >= 2
    assert len(bundle.price_scenarios) >= 3
    ids = {preset.id for preset in bundle.technologies}
    assert ids == {"large_lwr", "lwr_smr", "advanced_smr"}
    scenario_ids = {scenario.id for scenario in bundle.price_scenarios}
    assert {"low", "central", "high"} <= scenario_ids
    assert all(preset.tax_rate.central == 0.0 for preset in bundle.financings)


def test_no_placeholders_and_full_provenance(bundle) -> None:
    placeholders = []
    missing = []
    for path, parameter in _walk_parameters(bundle):
        if getattr(parameter, "status", DataStatus.SOURCED) is DataStatus.PLACEHOLDER:
            placeholders.append(path)
        if not getattr(parameter, "source", None) or not getattr(parameter, "source_date", None):
            missing.append(path)
        if getattr(parameter, "tag", None) not in set(Tag):
            missing.append(f"{path}: invalid tag")
    assert not placeholders, f"placeholder values remain: {placeholders}"
    assert not missing, f"missing provenance: {missing}"


def test_projects_have_sources_and_enough_fits() -> None:
    path = DATA / "projects.csv"
    assert path.exists()
    with path.open("r", encoding="utf-8", newline="") as handle:
        rows = list(csv.DictReader(handle))
    assert len(rows) >= 15
    required = {
        "project_id",
        "name",
        "country",
        "reactor_type",
        "net_MWe",
        "source_url",
        "source_date",
        "quality_flag",
        "normalized_cost_2026EUR_per_kW",
        "actual_duration_years",
    }
    assert required <= set(rows[0])
    for row in rows:
        assert row["source_url"].startswith("http")
        assert row["source_date"]
        assert row["quality_flag"] in {"A", "B", "C"}
    fit_rows = [
        row
        for row in rows
        if str(row.get("fit_eligible", "")).lower() == "true" and row["quality_flag"] in {"A", "B"}
    ]
    assert len(fit_rows) >= 8
    for row in fit_rows:
        assert float(row["normalized_cost_2026EUR_per_kW"]) > 1000

    duration_rows = [
        row
        for row in rows
        if str(row.get("duration_fit_eligible", "")).lower() == "true"
        and row["quality_flag"] in {"A", "B"}
    ]
    assert len(duration_rows) >= 8


def test_every_planned_technology_has_a_sourced_reference_class(bundle) -> None:
    for preset in bundle.technologies:
        assert preset.reference_class.sample_size >= 0
        assert preset.reference_class.source
        assert preset.overnight_cost_eur_kw.source
        assert preset.build_time_years.source
        assert preset.capacity_factor.source
        if preset.id == "advanced_smr":
            assert preset.reference_class.sample_size == 0
            assert preset.warnings


def test_source_registry_has_entries(bundle) -> None:
    registry = source_registry(str(DATA))
    assert len(registry) >= 10
    assert all(entry["date"] for entry in registry)


def test_backtest_artifact_matches_data_version(bundle) -> None:
    path = ROOT / "backtest" / "results.json"
    assert path.exists()
    payload = json.loads(path.read_text(encoding="utf-8"))
    assert payload["data_version"] == bundle.data_version
    assert payload["projects"]
    assert 0.0 <= payload["targets"]["share_inside_p10_p90"] <= 1.0
