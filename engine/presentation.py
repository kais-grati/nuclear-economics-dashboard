"""Build the presentation-facing input metadata that the UI renders."""

from __future__ import annotations

import math

from engine.distributions import quantile
from engine.labels import (
    INPUT_BOUNDS,
    INPUT_GROUPS,
    INPUT_LABELS,
    PARAMETER_KEYS,
)
from engine.models import (
    Case,
    DataBundle,
    FinancingPreset,
    LocalizedText,
    PriceScenario,
    TechnologyPreset,
)
from engine.resolve import ResolvedCase, resolve_case

_GROUP_ORDER = {
    "project": 0,
    "cost": 1,
    "schedule": 2,
    "operations": 3,
    "financing": 4,
    "market": 5,
    "site": 6,
}


def _distribution_payload(resolved: ResolvedCase, key: str) -> dict[str, object] | None:
    parameter = resolved.parameters[key]
    if parameter.kind == "fixed":
        return None
    return {
        "kind": parameter.kind,
        "p10": float(quantile(parameter, 0.1)),
        "p50": float(quantile(parameter, 0.5)),
        "p90": float(quantile(parameter, 0.9)),
        "sigma_log": parameter.sigma_log,
    }


def _default_resolved(resolved: ResolvedCase) -> ResolvedCase:
    default_case = Case(
        preset=resolved.case.preset,
        financing=resolved.case.financing,
        price_scenario=resolved.case.price_scenario,
        target_price_eur_mwh=None,
    )
    return resolve_case(resolved.bundle, default_case, {})


def build_input_specs(resolved: ResolvedCase) -> list[dict[str, object]]:
    default_values = _default_resolved(resolved).values
    specs: list[dict[str, object]] = []
    for key in PARAMETER_KEYS:
        parameter = resolved.parameters[key]
        current = float(resolved.values[key])
        default = float(default_values[key])
        tolerance = max(1e-9, abs(default) * 1e-6)
        changed = abs(current - default) > tolerance
        min_value, max_value, step, display = INPUT_BOUNDS[key]
        distribution = _distribution_payload(resolved, key)
        specs.append(
            {
                "key": key,
                "group": INPUT_GROUPS.get(key, "project"),
                "label": INPUT_LABELS[key].model_dump(),
                "unit": parameter.unit,
                "value": current,
                "default_value": default,
                "min": min_value,
                "max": max_value,
                "step": step,
                "tag": parameter.tag.value,
                "status": parameter.status.value,
                "source": parameter.source,
                "source_date": parameter.source_date.isoformat(),
                "url": parameter.url,
                "notes": parameter.notes,
                "sample_size": parameter.sample_size,
                "distribution": distribution,
                "is_override": changed
                or key in resolved.overrides
                or (
                    key == "target_price_eur_mwh"
                    and resolved.case.target_price_eur_mwh is not None
                ),
                "display": display,
            }
        )
    return sorted(specs, key=lambda item: _GROUP_ORDER[str(item["group"])])


def preset_summary(preset: TechnologyPreset) -> dict[str, object]:
    return {
        "id": preset.id,
        "name": preset.name.model_dump(),
        "short_name": preset.short_name.model_dump(),
        "description": preset.description.model_dump(),
        "capacity_mwe": preset.capacity_mwe.central,
        "reference_sample_size": preset.reference_class.sample_size,
        "reference_class": preset.reference_class.name.model_dump(),
    }


def financing_summary(preset: FinancingPreset) -> dict[str, object]:
    return {
        "id": preset.id,
        "name": preset.name.model_dump(),
        "description": preset.description.model_dump(),
        "wacc": float(preset.wacc),
        "debt_share": preset.debt_share.central,
        "cost_debt": preset.cost_debt.central,
        "cost_equity": preset.cost_equity.central,
        "tag": preset.debt_share.tag.value,
        "source": preset.debt_share.source,
        "source_date": preset.debt_share.source_date.isoformat(),
        "url": preset.debt_share.url,
    }


def price_scenario_summary(scenario: PriceScenario) -> dict[str, object]:
    return {
        "id": scenario.id,
        "name": scenario.name.model_dump(),
        "description": scenario.description.model_dump(),
        "capture_rate": scenario.capture_rate.central,
        "capacity_value_eur_kw_yr": scenario.capacity_value_eur_kw_yr.central,
        "prices": [
            {"year": point.year, "price_eur_mwh": point.price_eur_mwh}
            for point in scenario.prices
        ],
    }


def alternative_summary(bundle: DataBundle) -> dict[str, object]:
    alternative = bundle.alternative
    return {
        "label": alternative.label.model_dump(),
        "lcoe_eur_mwh": alternative.lcoe_eur_mwh.central,
        "firming_adder_eur_mwh": alternative.firming_adder_eur_mwh.central,
        "emission_factor_t_per_mwh": alternative.emission_factor_t_per_mwh.central,
        "nuclear_emission_factor_t_per_mwh": alternative.nuclear_emission_factor_t_per_mwh.central,
        "note": alternative.note.model_dump(),
    }


def resolved_payload(resolved: ResolvedCase) -> dict[str, object]:
    values = resolved.values
    return {
        "preset": resolved.technology.id,
        "preset_name": resolved.technology.name.model_dump(),
        "financing": resolved.financing.id,
        "financing_name": resolved.financing.name.model_dump(),
        "price_scenario": resolved.price_scenario.id,
        "price_scenario_name": resolved.price_scenario.name.model_dump(),
        "discount_rate": resolved.discount_rate,
        "capacity_mwe": values["capacity_mwe"],
        "units": int(values["units"]),
        "lifetime_years": int(round(values["lifetime_years"])),
        "overnight_cost_eur_kw": values["overnight_cost_eur_kw"],
        "build_time_years": values["build_time_years"],
        "licensing_time_years": values["licensing_time_years"],
        "capacity_factor": values["capacity_factor"],
        "target_price_eur_mwh": resolved.target_price_eur_mwh,
        "inputs": build_input_specs(resolved),
    }


def localized(en: str, it: str) -> LocalizedText:
    return LocalizedText(en=en, it=it)


def is_finite(value: float) -> bool:
    return math.isfinite(value)
