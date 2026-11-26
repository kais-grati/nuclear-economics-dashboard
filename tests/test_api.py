from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api.data import clear_data_cache
from api.main import _cached_run, app

CASE = {
    "preset": "large_lwr",
    "financing": "merchant",
    "price_scenario": "central",
}


@pytest.fixture()
def client(monkeypatch: pytest.MonkeyPatch, data_files: Path) -> Iterator[TestClient]:
    monkeypatch.setenv("NUCLEAR_DATA_DIR", str(data_files))
    monkeypatch.setenv("NUCLEAR_BACKTEST_FILE", str(data_files / "missing-backtest.json"))
    clear_data_cache()
    _cached_run.cache_clear()
    try:
        yield TestClient(app)
    finally:
        clear_data_cache()
        _cached_run.cache_clear()


def run_body(n_samples: int = 300, *, include_sensitivity: bool = False) -> dict:
    return {
        "case": CASE,
        "overrides": {},
        "seed": 42,
        "n_samples": n_samples,
        "include_sensitivity": include_sensitivity,
        "include_heatmaps": include_sensitivity,
    }


def test_health_and_defaults(client: TestClient) -> None:
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    response = client.get("/api/defaults/large_lwr")
    assert response.status_code == 200
    payload = response.json()
    assert len(payload["presets"]) == 3
    assert len(payload["financings"]) == 2
    assert len(payload["price_scenarios"]) == 3
    assert payload["presets_meta"]["default_financing"] == "merchant"
    assert payload["inputs"]
    input_spec = payload["inputs"][0]
    for key in ("key", "unit", "value", "tag", "source", "source_date", "status"):
        assert key in input_spec
    assert all(item["status"] == "sourced" for item in payload["inputs"])

    missing = client.get("/api/defaults/not-a-preset")
    assert missing.status_code == 404


def test_run_contract(client: TestClient) -> None:
    response = client.post("/api/run", json=run_body())
    assert response.status_code == 200
    payload = response.json()
    assert set(payload) >= {
        "meta",
        "case",
        "resolved",
        "kpis",
        "distributions",
        "cashflow",
        "tornado",
        "sobol",
        "variance_by_tag",
        "breakevens",
        "heatmaps",
        "comparisons",
        "warnings",
    }
    assert payload["meta"]["seed"] == 42
    assert payload["meta"]["n_samples"] == 300
    assert payload["meta"]["engine_version"]
    assert payload["meta"]["data_version"] == "test-2026.11.1"
    kpis = payload["kpis"]
    for key in ("lcoe", "npv", "irr", "peak_funding", "abatement_cost"):
        assert kpis[key]["p10"] <= kpis[key]["p50"] <= kpis[key]["p90"]
    assert 0.0 <= kpis["p_npv_negative"] <= 1.0
    assert len(payload["distributions"]["lcoe"]["counts"]) == 52
    assert payload["cashflow"]["series"]
    assert all(len(series["values"]) == len(payload["cashflow"]["years"]) for series in payload["cashflow"]["series"])
    assert len(payload["breakevens"]) == 4
    assert len(payload["comparisons"]["financing"]) == 2
    assert len(payload["comparisons"]["technology"]) == 3
    assert payload["warnings"]
    assert payload["resolved"]["inputs"][0]["source"]


def test_seed_and_cache_are_reproducible(client: TestClient) -> None:
    first = client.post("/api/run", json=run_body()).json()
    second = client.post("/api/run", json=run_body()).json()
    assert first["kpis"] == second["kpis"]
    assert first["meta"]["computed_at"] == second["meta"]["computed_at"]

    changed_seed = client.post("/api/run", json={**run_body(), "seed": 43}).json()
    assert changed_seed["meta"]["seed"] == 43
    assert changed_seed["kpis"]["npv"]["p10"] != first["kpis"]["npv"]["p10"]


def test_overrides_flow_through_and_are_flagged(client: TestClient) -> None:
    body = run_body()
    body["overrides"] = {"overnight_cost_eur_kw": 9000}
    response = client.post("/api/run", json=body)
    assert response.status_code == 200
    payload = response.json()
    cost_input = next(
        item for item in payload["resolved"]["inputs"] if item["key"] == "overnight_cost_eur_kw"
    )
    assert cost_input["is_override"] is True
    assert cost_input["value"] == 9000

    invalid = client.post(
        "/api/run", json={**body, "overrides": {"not_a_parameter": 1}}
    )
    assert invalid.status_code == 422

    bad_range = client.post(
        "/api/run", json={**body, "overrides": {"capacity_factor": 1.4}}
    )
    assert bad_range.status_code == 422


def test_target_price_is_echoed_and_used(client: TestClient) -> None:
    body = run_body()
    body["case"] = {**CASE, "target_price_eur_mwh": 120}
    payload = client.post("/api/run", json=body).json()
    assert payload["case"]["target_price_eur_mwh"] == pytest.approx(120)
    assert payload["resolved"]["target_price_eur_mwh"] == pytest.approx(120)
    target_input = next(
        item for item in payload["resolved"]["inputs"]
        if item["key"] == "target_price_eur_mwh"
    )
    assert target_input["is_override"] is True


def test_methods_spec_is_engine_served(client: TestClient) -> None:
    response = client.get("/api/methods")
    assert response.status_code == 200
    payload = response.json()
    assert payload["banner"]["it"].startswith("Assume autorizzazione")
    assert len(payload["equations"]) >= 8
    assert any(item["id"] == "lcoe" for item in payload["equations"])


def test_sources_registry(client: TestClient) -> None:
    response = client.get("/api/sources")
    assert response.status_code == 200
    payload = response.json()
    assert payload["data_version"] == "test-2026.11.1"
    assert payload["sources"]
    for source in payload["sources"]:
        for key in ("id", "title", "publisher", "url", "date", "used_by", "tags"):
            assert key in source


def test_backtest_404_when_missing(client: TestClient) -> None:
    response = client.get("/api/backtest")
    assert response.status_code == 404


def test_full_sensitivity_payload(client: TestClient) -> None:
    payload = client.post(
        "/api/run", json=run_body(n_samples=400, include_sensitivity=True)
    ).json()
    assert len(payload["tornado"]) == 8
    assert len(payload["sobol"]) == 8
    assert len(payload["variance_by_tag"]) == 3
    assert payload["heatmaps"]
    for heatmap in payload["heatmaps"].values():
        assert len(heatmap["z"]) == len(heatmap["y"])
        assert all(len(row) == len(heatmap["x"]) for row in heatmap["z"])
    assert abs(sum(item["share"] for item in payload["variance_by_tag"]) - 1.0) < 1e-6


def test_openapi_schema_available(client: TestClient) -> None:
    response = client.get("/api/openapi.json")
    assert response.status_code == 200
    spec = response.json()
    assert "/api/run" in spec["paths"]
    assert "/api/defaults/{preset}" in spec["paths"]
    assert "/api/sources" in spec["paths"]
    assert "/api/backtest" in spec["paths"]
    assert "/api/openapi.json" in spec["paths"] or spec["openapi"].startswith("3.")
