"""Orchestrate one fully reproducible screening run."""

from __future__ import annotations

import time
from datetime import UTC, datetime
from typing import cast

import numpy as np

from engine.breakeven import calculate_breakevens
from engine.cashflow import BatchResult, evaluate_batch, evaluate_deterministic, inputs_from_samples
from engine.compare import calculate_comparisons
from engine.heatmaps import calculate_heatmaps
from engine.models import DataBundle, RunRequest, Tag
from engine.presentation import (
    build_input_specs,
    financing_summary,
    preset_summary,
    price_scenario_summary,
    resolved_payload,
)
from engine.resolve import resolve_case
from engine.sampling import sample_inputs
from engine.sensitivity import sobol_sensitivity, tornado
from engine.stats import histogram, irr_summary, probability_below, summary
from engine.version import ENGINE_VERSION
from engine.warnings import build_warnings

_CASHFLOW_LABELS = {
    "revenue": {"en": "Revenue", "it": "Ricavi"},
    "opex": {"en": "O&M, fuel and provisions", "it": "O&M, combustibile e accantonamenti"},
    "capex": {"en": "Capital and development spend", "it": "Capex e spese di sviluppo"},
    "net": {"en": "Net annual cash flow", "it": "Cash flow netto annuo"},
    "cumulative": {"en": "Cumulative project position", "it": "Posizione cumulata di progetto"},
}
_PHASE_LABELS = {
    "licensing": {"en": "Licensing & development", "it": "Autorizzazione e sviluppo"},
    "construction": {"en": "Construction", "it": "Costruzione"},
    "operation": {"en": "Operation", "it": "Operazione"},
    "decommissioning": {"en": "Decommissioning", "it": "Smantellamento"},
}


def _abatement_kpi(
    lcoe_values: np.ndarray,
    bundle: DataBundle,
) -> dict[str, object]:
    alternative = bundle.alternative
    reference = (
        alternative.lcoe_eur_mwh.central + alternative.firming_adder_eur_mwh.central
    )
    emission_gap = (
        alternative.emission_factor_t_per_mwh.central
        - alternative.nuclear_emission_factor_t_per_mwh.central
    )
    if emission_gap <= 0:
        payload = summary(np.array([]), "EUR_2026/t")
        payload.update(
            {
                "reference_label": alternative.label.model_dump(),
                "reference_lcoe_eur_mwh": reference,
                "emission_difference_t_per_mwh": emission_gap,
            }
        )
        return payload
    values = (lcoe_values - reference) / emission_gap
    payload = summary(values, "EUR_2026/t")
    payload.update(
        {
            "reference_label": alternative.label.model_dump(),
            "reference_lcoe_eur_mwh": reference,
            "emission_difference_t_per_mwh": emission_gap,
        }
    )
    return payload


def _cashflow_payload(central: BatchResult) -> dict[str, object]:
    years = [int(year) for year in central.years.tolist()]
    series = []
    for key in ("revenue", "opex", "capex", "net", "cumulative"):
        values = central.series.get(key)
        if values is None:
            continue
        series.append(
            {
                "key": key,
                "label": _CASHFLOW_LABELS[key],
                "values": [float(value / 1e6) for value in values],
            }
        )
    phases = []
    for phase in central.phases:
        key = str(phase["key"])
        phases.append(
            {
                "key": key,
                "label": _PHASE_LABELS[key],
                "start_year": phase["start_year"],
                "end_year": phase["end_year"],
            }
        )
    return {
        "x_unit": "year",
        "y_unit": "EUR_2026_million",
        "years": years,
        "series": series,
        "phases": phases,
    }


def run_case(bundle: DataBundle, request: RunRequest) -> dict[str, object]:
    started = time.perf_counter()
    resolved = resolve_case(bundle, request.case, request.overrides)
    seed = int(request.seed)
    n_samples = int(request.n_samples)

    # 1. Monte Carlo distribution of the case.
    samples = sample_inputs(resolved, n_samples=n_samples, seed=seed)
    batch_inputs = inputs_from_samples(resolved, samples, compute_irr=True)
    mc = evaluate_batch(batch_inputs)

    finite_lcoe = mc.lcoe_eur_mwh[np.isfinite(mc.lcoe_eur_mwh)]
    finite_npv = mc.npv_eur[np.isfinite(mc.npv_eur)]
    finite_irr = mc.irr
    finite_peak = mc.peak_funding_eur[np.isfinite(mc.peak_funding_eur)]

    # 2. Deterministic central cash-flow profile for the chart.
    central = evaluate_deterministic(resolved, keep_series=True, compute_irr=True)

    # 3. Sensitivities.
    tornado_items: list[dict[str, object]] = []
    sobol_items: list[dict[str, object]] = []
    variance_by_tag: list[dict[str, object]] = [
        {"tag": tag.value, "share": 0.0}
        for tag in (Tag.MEASURED, Tag.REFERENCE, Tag.ASSUMED)
    ]
    if request.include_sensitivity:
        tornado_items = tornado(resolved)
        sobol_items, variance_by_tag = sobol_sensitivity(resolved, seed=seed)
    a_share = next(
        (cast(float, item["share"]) for item in variance_by_tag if item["tag"] == "A"),
        0.0,
    )

    warnings = build_warnings(
        resolved,
        a_share=a_share,
        confidence_threshold=bundle.simulation.confidence_threshold_a_share,
    )

    npv_millions = finite_npv / 1e6
    peak_millions = finite_peak / 1e6
    kpis = {
        "lcoe": summary(finite_lcoe, "EUR_2026/MWh"),
        "npv": summary(npv_millions, "EUR_2026_million"),
        "irr": irr_summary(finite_irr),
        "peak_funding": summary(peak_millions, "EUR_2026_million"),
        "p_npv_negative": probability_below(finite_npv),
        "abatement_cost": _abatement_kpi(finite_lcoe, bundle),
    }

    distributions = {
        "lcoe": histogram(
            finite_lcoe,
            unit="EUR_2026/MWh",
            target_line=resolved.target_price_eur_mwh,
        ),
        "npv": histogram(npv_millions, unit="EUR_2026_million", zero_line=True),
    }

    breakevens = calculate_breakevens(resolved)
    heatmaps = calculate_heatmaps(resolved) if request.include_heatmaps else {}
    comparisons = calculate_comparisons(resolved)

    duration_ms = (time.perf_counter() - started) * 1000.0
    provenance = {
        "engine_version": ENGINE_VERSION,
        "data_version": bundle.data_version,
        "seed": seed,
        "n_samples": n_samples,
        "computed_at": datetime.now(UTC).isoformat(),
        "duration_ms": round(duration_ms, 1),
        "price_year": bundle.price_year,
    }
    resolved_payload_data = resolved_payload(resolved)
    resolved_payload_data["inputs"] = build_input_specs(resolved)

    return {
        "meta": provenance,
        "case": {
            "preset": resolved.technology.id,
            "financing": resolved.financing.id,
            "price_scenario": resolved.price_scenario.id,
            "target_price_eur_mwh": resolved.target_price_eur_mwh,
        },
        "resolved": resolved_payload_data,
        "kpis": kpis,
        "distributions": distributions,
        "cashflow": _cashflow_payload(central),
        "tornado": tornado_items,
        "sobol": sobol_items,
        "variance_by_tag": variance_by_tag,
        "breakevens": breakevens,
        "heatmaps": heatmaps,
        "comparisons": comparisons,
        "warnings": warnings,
        "context": {
            "presets": [preset_summary(preset) for preset in bundle.technologies],
            "financings": [financing_summary(item) for item in bundle.financings],
            "price_scenarios": [
                price_scenario_summary(item) for item in bundle.price_scenarios
            ],
        },
    }
