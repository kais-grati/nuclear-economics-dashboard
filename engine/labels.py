"""Human-facing metadata for engine inputs, shared by the API and tests."""

from __future__ import annotations

from typing import Final

from engine.models import LocalizedText

INPUT_LABELS: Final[dict[str, LocalizedText]] = {
    "capacity_mwe": LocalizedText(en="Net capacity per unit", it="Potenza netta per unità"),
    "units": LocalizedText(en="Number of units", it="Numero di unità"),
    "lifetime_years": LocalizedText(en="Operating lifetime", it="Vita operativa"),
    "overnight_cost_eur_kw": LocalizedText(
        en="Overnight capital cost", it="Costo overnight"
    ),
    "build_time_years": LocalizedText(en="Construction time", it="Durata costruzione"),
    "licensing_time_years": LocalizedText(
        en="Licensing and development time", it="Tempo di autorizzazione e sviluppo"
    ),
    "development_cost_eur_kw": LocalizedText(
        en="Development spend", it="Spesa di sviluppo"
    ),
    "capacity_factor": LocalizedText(
        en="Steady-state capacity factor", it="Fattore di carico a regime"
    ),
    "ramp_years": LocalizedText(en="Capacity-factor ramp-up", it="Ramp-up del fattore di carico"),
    "fixed_om_eur_kw_yr": LocalizedText(
        en="Fixed O&M", it="O&M fissi"
    ),
    "variable_om_eur_mwh": LocalizedText(
        en="Variable O&M", it="O&M variabili"
    ),
    "fuel_eur_mwh": LocalizedText(en="Fuel cost", it="Costo del combustibile"),
    "decommissioning_eur_kw": LocalizedText(
        en="Decommissioning and waste provision", it="Accantonamento smantellamento e rifiuti"
    ),
    "siting_cost_multiplier": LocalizedText(
        en="Siting cost multiplier", it="Moltiplicatore costi di sito"
    ),
    "debt_share": LocalizedText(en="Debt share", it="Quota di debito"),
    "cost_debt": LocalizedText(en="Cost of debt", it="Costo del debito"),
    "cost_equity": LocalizedText(en="Cost of equity", it="Costo del capitale proprio"),
    "discount_rate": LocalizedText(en="Real discount rate (WACC)", it="Tasso reale (WACC)"),
    "target_price_eur_mwh": LocalizedText(en="Target price", it="Prezzo obiettivo"),
    "capture_rate": LocalizedText(en="Baseload capture rate", it="Tasso di cattura baseload"),
    "capacity_value_eur_kw_yr": LocalizedText(
        en="Capacity value", it="Valore della capacità"
    ),
}

INPUT_GROUPS: Final[dict[str, str]] = {
    "capacity_mwe": "project",
    "units": "project",
    "lifetime_years": "project",
    "overnight_cost_eur_kw": "cost",
    "build_time_years": "schedule",
    "licensing_time_years": "schedule",
    "development_cost_eur_kw": "cost",
    "capacity_factor": "operations",
    "ramp_years": "operations",
    "fixed_om_eur_kw_yr": "operations",
    "variable_om_eur_mwh": "operations",
    "fuel_eur_mwh": "operations",
    "decommissioning_eur_kw": "operations",
    "siting_cost_multiplier": "site",
    "debt_share": "financing",
    "cost_debt": "financing",
    "cost_equity": "financing",
    "discount_rate": "financing",
    "target_price_eur_mwh": "market",
    "capture_rate": "market",
    "capacity_value_eur_kw_yr": "market",
}

INPUT_UNITS: Final[dict[str, str]] = {
    "capacity_mwe": "MWe",
    "units": "units",
    "lifetime_years": "years",
    "overnight_cost_eur_kw": "EUR_2026/kW",
    "build_time_years": "years",
    "licensing_time_years": "years",
    "development_cost_eur_kw": "EUR_2026/kW",
    "capacity_factor": "fraction",
    "ramp_years": "years",
    "fixed_om_eur_kw_yr": "EUR_2026/kW-yr",
    "variable_om_eur_mwh": "EUR_2026/MWh",
    "fuel_eur_mwh": "EUR_2026/MWh",
    "decommissioning_eur_kw": "EUR_2026/kW",
    "siting_cost_multiplier": "factor",
    "debt_share": "fraction",
    "cost_debt": "fraction",
    "cost_equity": "fraction",
    "discount_rate": "fraction",
    "target_price_eur_mwh": "EUR_2026/MWh",
    "capture_rate": "fraction",
    "capacity_value_eur_kw_yr": "EUR_2026/kW-yr",
}

INPUT_BOUNDS: Final[dict[str, tuple[float, float, float, str]]] = {
    # min, max, step, display
    "capacity_mwe": (50, 1800, 10, "number"),
    "units": (1, 6, 1, "integer"),
    "lifetime_years": (20, 80, 1, "integer"),
    "overnight_cost_eur_kw": (2500, 16000, 100, "number"),
    "build_time_years": (3, 20, 0.1, "number"),
    "licensing_time_years": (1, 12, 0.1, "number"),
    "development_cost_eur_kw": (0, 400, 10, "number"),
    "capacity_factor": (0.35, 0.97, 0.005, "percent"),
    "ramp_years": (0, 10, 0.5, "number"),
    "fixed_om_eur_kw_yr": (20, 250, 5, "number"),
    "variable_om_eur_mwh": (0, 30, 0.5, "number"),
    "fuel_eur_mwh": (0, 30, 0.5, "number"),
    "decommissioning_eur_kw": (0, 600, 10, "number"),
    "siting_cost_multiplier": (0.9, 1.8, 0.01, "number"),
    "debt_share": (0, 0.9, 0.01, "percent"),
    "cost_debt": (0.0, 0.15, 0.001, "percent"),
    "cost_equity": (0.02, 0.2, 0.001, "percent"),
    "discount_rate": (0.005, 0.2, 0.001, "percent"),
    "target_price_eur_mwh": (20, 250, 1, "number"),
    "capture_rate": (0.4, 1.0, 0.01, "percent"),
    "capacity_value_eur_kw_yr": (0, 200, 5, "number"),
}

PARAMETER_KEYS: Final[tuple[str, ...]] = tuple(INPUT_LABELS)

# Parameters that carry a distribution into the Monte Carlo layer.
SAMPLED_KEYS: Final[tuple[str, ...]] = (
    "overnight_cost_eur_kw",
    "build_time_years",
    "licensing_time_years",
    "capacity_factor",
    "fixed_om_eur_kw_yr",
    "variable_om_eur_mwh",
    "fuel_eur_mwh",
    "decommissioning_eur_kw",
)
