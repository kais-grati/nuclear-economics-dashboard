"""Turn a case plus sparse overrides into a fully resolved, validated model state."""

from __future__ import annotations

from dataclasses import dataclass, field

from engine.distributions import p10_p90
from engine.labels import SAMPLED_KEYS
from engine.models import (
    EDITABLE_KEYS,
    Case,
    DataBundle,
    FinancingPreset,
    Parameter,
    PricePoint,
    PriceScenario,
    TechnologyPreset,
)

_TECH_KEYS = (
    "capacity_mwe",
    "units",
    "lifetime_years",
    "overnight_cost_eur_kw",
    "build_time_years",
    "licensing_time_years",
    "development_cost_eur_kw",
    "capacity_factor",
    "ramp_years",
    "ramp_start_fraction",
    "fixed_om_eur_kw_yr",
    "variable_om_eur_mwh",
    "fuel_eur_mwh",
    "decommissioning_eur_kw",
    "siting_cost_multiplier",
)
_FINANCE_KEYS = ("debt_share", "cost_debt", "cost_equity")


class ResolutionError(ValueError):
    """Raised when a case cannot be resolved from the supplied inputs."""


@dataclass
class ResolvedCase:
    bundle: DataBundle
    case: Case
    technology: TechnologyPreset
    financing: FinancingPreset
    price_scenario: PriceScenario
    overrides: dict[str, float]
    parameters: dict[str, Parameter] = field(default_factory=dict)
    values: dict[str, float] = field(default_factory=dict)
    discount_rate: float = 0.0
    target_price_eur_mwh: float = 0.0

    def value(self, key: str) -> float:
        return self.values[key]

    def p10_p90(self, key: str) -> tuple[float, float]:
        return p10_p90(self.parameters[key])

    @property
    def sampled_parameters(self) -> dict[str, Parameter]:
        return {key: self.parameters[key] for key in SAMPLED_KEYS}

    @property
    def capacity_mw(self) -> float:
        return self.values["capacity_mwe"] * self.values["units"]

    def with_values(self, overrides: dict[str, float]) -> ResolvedCase:
        """Return a copy with additional overrides, used by scenario engines."""
        merged = {**self.overrides, **overrides}
        return resolve_case(self.bundle, self.case, merged)

    def derived_price_path(self) -> tuple[list[int], list[float]]:
        points: list[PricePoint] = self.price_scenario.prices
        return [point.year for point in points], [point.price_eur_mwh for point in points]


def _parameter_map(bundle: DataBundle, technology: TechnologyPreset,
                   financing: FinancingPreset, scenario: PriceScenario
                   ) -> dict[str, Parameter]:
    mapping = {key: getattr(technology, key) for key in _TECH_KEYS}
    mapping.update({key: getattr(financing, key) for key in _FINANCE_KEYS})
    mapping["capture_rate"] = scenario.capture_rate
    mapping["capacity_value_eur_kw_yr"] = scenario.capacity_value_eur_kw_yr
    mapping["target_price_eur_mwh"] = bundle.simulation.default_target_price_eur_mwh
    return mapping


def _derived_discount_parameter(base: Parameter, wacc: float, financing: FinancingPreset) -> Parameter:
    return Parameter(
        unit="fraction",
        tag=base.tag,
        status=base.status,
        source=(
            "Derived: WACC = debt share × cost of debt × (1 − tax) + "
            "equity share × cost of equity. "
            f"Financing preset: {financing.name.en}."
        ),
        source_date=base.source_date,
        url=base.url,
        notes=base.notes,
        distribution="fixed",
        value=wacc,
    )


def resolve_case(
    bundle: DataBundle,
    case: Case,
    overrides: dict[str, float] | None = None,
) -> ResolvedCase:
    overrides = dict(overrides or {})
    unknown = set(overrides) - set(EDITABLE_KEYS)
    if unknown:
        raise ResolutionError(f"unknown override key(s): {', '.join(sorted(unknown))}")

    try:
        technology = bundle.technology(case.preset)
        financing = bundle.financing(case.financing)
        scenario = bundle.price_scenario(case.price_scenario)
    except KeyError as exc:
        raise ResolutionError(str(exc)) from exc

    parameters = _parameter_map(bundle, technology, financing, scenario)
    for key, value in overrides.items():
        if key in {"discount_rate", "target_price_eur_mwh"}:
            continue
        base = parameters.get(key)
        if base is None:
            raise ResolutionError(f"parameter {key} cannot be overridden")
        try:
            parameters[key] = base.with_central(value)
        except ValueError as exc:
            raise ResolutionError(f"invalid override for {key}: {exc}") from exc

    # WACC uses the (possibly overridden) financing parameters.
    tax = financing.tax_rate.central
    wd = parameters["debt_share"].central
    rd = parameters["cost_debt"].central
    re = parameters["cost_equity"].central
    wacc = wd * rd * (1 - tax) + (1 - wd) * re
    if "discount_rate" in overrides:
        wacc = overrides["discount_rate"]
    discount_base = financing.debt_share
    parameters["discount_rate"] = _derived_discount_parameter(discount_base, wacc, financing)

    target = bundle.simulation.default_target_price_eur_mwh.central
    if "target_price_eur_mwh" in overrides:
        target = overrides["target_price_eur_mwh"]
    if case.target_price_eur_mwh is not None:
        target = case.target_price_eur_mwh
    parameters["target_price_eur_mwh"] = (
        bundle.simulation.default_target_price_eur_mwh.with_central(target)
    )

    values = {key: parameter.central for key, parameter in parameters.items()}

    if values["capacity_mwe"] <= 0:
        raise ResolutionError("capacity must be positive")
    if values["units"] < 1:
        raise ResolutionError("at least one unit is required")
    values["units"] = float(round(values["units"]))
    if values["lifetime_years"] <= 5:
        raise ResolutionError("operating lifetime must exceed 5 years")
    if not 0 < values["capacity_factor"] < 1:
        raise ResolutionError("capacity factor must be between 0 and 1")
    if values["build_time_years"] <= 0 or values["licensing_time_years"] <= 0:
        raise ResolutionError("construction and licensing durations must be positive")
    if not 0 <= values["debt_share"] <= 1:
        raise ResolutionError("debt share must be between 0 and 1")
    if not -0.5 < wacc < 0.5:
        raise ResolutionError("real discount rate must be between -50% and 50%")
    if any(values[k] < 0 for k in (
        "overnight_cost_eur_kw",
        "development_cost_eur_kw",
        "fixed_om_eur_kw_yr",
        "variable_om_eur_mwh",
        "fuel_eur_mwh",
        "decommissioning_eur_kw",
        "cost_debt",
        "cost_equity",
    )):
        raise ResolutionError("cost inputs cannot be negative")
    if values["ramp_years"] < 0:
        raise ResolutionError("ramp-up duration cannot be negative")

    return ResolvedCase(
        bundle=bundle,
        case=case,
        technology=technology,
        financing=financing,
        price_scenario=scenario,
        overrides=overrides,
        parameters=parameters,
        values=values,
        discount_rate=wacc,
        target_price_eur_mwh=target,
    )
