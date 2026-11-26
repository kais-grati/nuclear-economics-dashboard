"""HTTP API. Every numeric result comes from the pure engine."""

from __future__ import annotations

import os
from functools import lru_cache

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from api.data import (
    ROOT,
    DataLoadError,
    data_dir,
    load_backtest,
    load_data,
    load_sites,
    source_registry,
)
from engine.methods import methods_payload
from engine.models import Case, RunRequest
from engine.orchestrator import run_case
from engine.presentation import (
    alternative_summary,
    build_input_specs,
    financing_summary,
    preset_summary,
    price_scenario_summary,
)
from engine.resolve import ResolutionError, resolve_case
from engine.version import ENGINE_VERSION

DESCRIPTION = """
Conditional techno-economic screening for new nuclear capacity in Italy.

**Assumes unrestricted authorization and political stability. Results are conditional
screening estimates, not forecasts.**

Every run is seeded and returns the engine version, data version and seed. All money is
in constant 2026 EUR and discounted at a real WACC.
"""

app = FastAPI(
    title="Nuclear Feasibility Screening API — Italy",
    version=ENGINE_VERSION,
    description=DESCRIPTION,
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in os.environ.get(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        ).split(",")
        if origin.strip()
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


def _default_financing(bundle: object) -> str:
    assert hasattr(bundle, "financings")
    ids = [preset.id for preset in bundle.financings]
    return "merchant" if "merchant" in ids else ids[0]


def _default_price_scenario(bundle: object) -> str:
    assert hasattr(bundle, "price_scenarios")
    ids = [scenario.id for scenario in bundle.price_scenarios]
    return "central" if "central" in ids else ids[0]


@app.get("/api/health")
def health() -> dict[str, object]:
    try:
        bundle = load_data(str(data_dir()))
        return {
            "status": "ok",
            "engine_version": ENGINE_VERSION,
            "data_version": bundle.data_version,
        }
    except DataLoadError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.get("/api/defaults/{preset}")
def defaults(
    preset: str,
    financing: str | None = Query(default=None),
    price_scenario: str | None = Query(default=None),
) -> dict[str, object]:
    try:
        bundle = load_data(str(data_dir()))
    except DataLoadError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    try:
        selected_preset = bundle.technology(preset)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    selected_financing = financing or _default_financing(bundle)
    selected_scenario = price_scenario or _default_price_scenario(bundle)
    try:
        case = Case(
            preset=preset,
            financing=selected_financing,
            price_scenario=selected_scenario,
        )
        resolved = resolve_case(bundle, case, {})
    except (ResolutionError, KeyError) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    try:
        sites = [site.model_dump(mode="json") for site in load_sites(str(data_dir()))]
    except DataLoadError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    simulation = bundle.simulation
    financing_payload = [financing_summary(item) for item in bundle.financings]
    financing_payload.sort(key=lambda item: (item["id"] != _default_financing(bundle), item["id"]))
    scenario_payload = [price_scenario_summary(item) for item in bundle.price_scenarios]
    scenario_payload.sort(
        key=lambda item: (item["id"] != _default_price_scenario(bundle), item["id"])
    )
    return {
        "data_version": bundle.data_version,
        "engine_version": ENGINE_VERSION,
        "released": bundle.released.isoformat(),
        "price_year": bundle.price_year,
        "currency": bundle.currency,
        "presets": [preset_summary(item) for item in bundle.technologies],
        "preset": preset_summary(selected_preset),
        "financings": financing_payload,
        "price_scenarios": scenario_payload,
        "sites": sites,
        "inputs": build_input_specs(resolved),
        "simulation": {
            "seed": simulation.default_seed,
            "default_samples": simulation.default_samples,
            "fast_samples": simulation.fast_samples,
            "high_precision_samples": simulation.high_precision_samples,
            "default_target_price_eur_mwh": simulation.default_target_price_eur_mwh.central,
            "rho_cost_build": simulation.rho_cost_build.central,
            "rho_licensing_build": simulation.rho_licensing_build.central,
            "rho_cost_licensing": simulation.rho_cost_licensing.central,
        },
        "alternative": alternative_summary(bundle),
        "presets_meta": {
            "default_financing": _default_financing(bundle),
            "default_price_scenario": _default_price_scenario(bundle),
        },
    }


@lru_cache(maxsize=24)
def _cached_run(
    directory: str,
    engine_version: str,
    data_version: str,
    request_json: str,
) -> dict[str, object]:
    del engine_version, data_version
    bundle = load_data(directory)
    request = RunRequest.model_validate_json(request_json)
    return run_case(bundle, request)


@app.post("/api/run")
def run(request: RunRequest) -> dict[str, object]:
    try:
        bundle = load_data(str(data_dir()))
        return _cached_run(
            str(data_dir()),
            ENGINE_VERSION,
            bundle.data_version,
            request.model_dump_json(),
        )
    except DataLoadError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except (ResolutionError, KeyError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/api/methods")
def methods() -> dict[str, object]:
    return {"engine_version": ENGINE_VERSION, **methods_payload()}


@app.get("/api/sources")
def sources() -> dict[str, object]:
    try:
        bundle = load_data(str(data_dir()))
        records = source_registry(str(data_dir()))
    except DataLoadError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return {"data_version": bundle.data_version, "sources": records}


@app.get("/api/backtest")
def backtest() -> dict[str, object]:
    payload = load_backtest()
    if payload is None:
        raise HTTPException(
            status_code=404,
            detail="Back-test artefact not published yet.",
        )
    return payload


# Serve the built SPA in production when available (Docker image includes web/dist).
_DIST = ROOT / "web" / "dist"
if _DIST.exists():
    app.mount("/", StaticFiles(directory=str(_DIST), html=True), name="spa")
