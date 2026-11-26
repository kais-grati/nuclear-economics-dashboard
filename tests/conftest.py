from __future__ import annotations

from datetime import date
from pathlib import Path

import pytest
import yaml

from engine.models import (
    AlternativeAssumptions,
    Case,
    DataBundle,
    FinancingPreset,
    LocalizedText,
    Parameter,
    PricePoint,
    PriceScenario,
    ReferenceClass,
    SimulationSettings,
    SpendProfile,
    TechnologyPreset,
)
from engine.resolve import resolve_case

D = date(2026, 11, 26)


def p(
    unit: str,
    tag: str = "R",
    distribution: str = "fixed",
    *,
    source: str = "Test source",
    **kwargs: float,
) -> Parameter:
    return Parameter(
        unit=unit,
        tag=tag,  # type: ignore[arg-type]
        source=source,
        source_date=D,
        distribution=distribution,  # type: ignore[arg-type]
        **kwargs,
    )


def fixed(value: float, unit: str, tag: str = "A", source: str = "Test source") -> Parameter:
    return p(unit, tag, "fixed", value=value, source=source)


def make_technology(
    tech_id: str,
    name_en: str,
    name_it: str,
    *,
    capacity: float = 1100,
    cost_median: float = 6500,
    build_median: float = 9,
    cf_mean: float = 0.85,
) -> TechnologyPreset:
    return TechnologyPreset(
        id=tech_id,
        name=LocalizedText(en=name_en, it=name_it),
        short_name=LocalizedText(en=name_en, it=name_it),
        description=LocalizedText(en="Test technology", it="Tecnologia di prova"),
        reference_class=ReferenceClass(
            key=tech_id,
            name=LocalizedText(en=name_en, it=name_it),
            sample_size=12,
            source="IAEA PRIS (test fixture)",
            source_date=D,
        ),
        capacity_mwe=fixed(capacity, "MWe", "M"),
        units=fixed(1, "units"),
        lifetime_years=fixed(60, "years"),
        overnight_cost_eur_kw=p(
            "EUR_2026/kW",
            "R",
            "lognormal",
            median=cost_median,
            sigma_log=0.32,
        ),
        build_time_years=p("years", "R", "lognormal", median=build_median, sigma_log=0.28),
        licensing_time_years=p("years", "R", "lognormal", median=4.0, sigma_log=0.22),
        development_cost_eur_kw=fixed(80, "EUR_2026/kW"),
        capacity_factor=p("fraction", "R", "beta", mean=cf_mean, sd=0.05),
        ramp_years=fixed(3, "years"),
        ramp_start_fraction=fixed(0.65, "fraction"),
        fixed_om_eur_kw_yr=p(
            "EUR_2026/kW-yr", "R", "triangular", low=60, mode=90, high=130
        ),
        variable_om_eur_mwh=p(
            "EUR_2026/MWh", "R", "triangular", low=1, mode=3, high=6
        ),
        fuel_eur_mwh=p("EUR_2026/MWh", "M", "triangular", low=5, mode=7, high=10),
        decommissioning_eur_kw=p(
            "EUR_2026/kW", "R", "triangular", low=100, mode=200, high=350
        ),
        spend_profile=SpendProfile(
            fractions=[0.03, 0.07, 0.12, 0.16, 0.18, 0.16, 0.12, 0.09, 0.05, 0.02],
            source="Test source",
            source_date=D,
        ),
        siting_cost_multiplier=fixed(1.0, "factor"),
        warnings=[],
    )


def make_financing(fin_id: str, debt: float, debt_cost: float, equity_cost: float) -> FinancingPreset:
    return FinancingPreset(
        id=fin_id,
        name=LocalizedText(en=fin_id.title(), it=fin_id.title()),
        description=LocalizedText(en="Test financing", it="Finanziamento di prova"),
        debt_share=fixed(debt, "fraction"),
        cost_debt=fixed(debt_cost, "fraction"),
        cost_equity=fixed(equity_cost, "fraction"),
        tax_rate=fixed(0.0, "fraction"),
    )


def make_price_scenario(scenario_id: str, base_price: float) -> PriceScenario:
    return PriceScenario(
        id=scenario_id,
        name=LocalizedText(en=scenario_id.title(), it=scenario_id.title()),
        description=LocalizedText(en="Test price path", it="Percorso prezzi di prova"),
        prices=[
            PricePoint(year=2026, price_eur_mwh=base_price),
            PricePoint(year=2035, price_eur_mwh=base_price * 1.05),
            PricePoint(year=2060, price_eur_mwh=base_price * 1.10),
        ],
        capture_rate=fixed(0.90, "fraction", "R"),
        capacity_value_eur_kw_yr=fixed(0.0, "EUR_2026/kW-yr"),
    )


def make_bundle() -> DataBundle:
    return DataBundle(
        data_version="test-2026.11.1",
        released=D,
        technologies=[
            make_technology("large_lwr", "Large LWR", "LWR grande"),
            make_technology(
                "lwr_smr",
                "Light-water SMR",
                "SMR ad acqua leggera",
                capacity=300,
                cost_median=9000,
                build_median=5,
                cf_mean=0.88,
            ),
            make_technology(
                "advanced_smr",
                "Advanced SMR",
                "SMR avanzato",
                capacity=150,
                cost_median=11000,
                build_median=6,
                cf_mean=0.90,
            ),
        ],
        financings=[
            make_financing("merchant", 0.60, 0.045, 0.090),
            make_financing("supported", 0.70, 0.035, 0.080),
        ],
        price_scenarios=[
            make_price_scenario("low", 70),
            make_price_scenario("central", 90),
            make_price_scenario("high", 115),
        ],
        simulation=SimulationSettings(
            rho_cost_build=fixed(0.65, "correlation"),
            rho_licensing_build=fixed(0.35, "correlation"),
            rho_cost_licensing=fixed(0.20, "correlation"),
            default_target_price_eur_mwh=fixed(100, "EUR_2026/MWh"),
            sobol_base_samples=64,
        ),
        alternative=AlternativeAssumptions(
            label=LocalizedText(en="Firmed renewables", it="Rinnovabili firmate"),
            lcoe_eur_mwh=fixed(75, "EUR_2026/MWh"),
            firming_adder_eur_mwh=fixed(20, "EUR_2026/MWh"),
            emission_factor_t_per_mwh=fixed(0.40, "tCO2/MWh"),
            nuclear_emission_factor_t_per_mwh=fixed(0.012, "tCO2/MWh"),
            note=LocalizedText(en="Simplified comparator.", it="Comparatore semplificato."),
        ),
    )


@pytest.fixture(scope="session")
def bundle() -> DataBundle:
    return make_bundle()


@pytest.fixture(scope="session")
def resolved(bundle: DataBundle):
    return resolve_case(
        bundle,
        Case(preset="large_lwr", financing="merchant", price_scenario="central"),
    )


@pytest.fixture()
def data_files(tmp_path: Path, bundle: DataBundle) -> Path:
    directory = tmp_path / "data"
    directory.mkdir()
    payload = bundle.model_dump(mode="json")
    scenarios = payload.pop("price_scenarios")
    for key in ("data_version", "released"):
        assert key in payload
    with (directory / "parameters.yaml").open("w", encoding="utf-8") as handle:
        yaml.safe_dump(payload, handle, sort_keys=False)
    with (directory / "price_scenarios.yaml").open("w", encoding="utf-8") as handle:
        yaml.safe_dump(
            {
                "data_version": bundle.data_version,
                "released": bundle.released.isoformat(),
                "price_scenarios": scenarios,
            },
            handle,
            sort_keys=False,
        )
    with (directory / "sites.csv").open("w", encoding="utf-8") as handle:
        handle.write(
            "site_id,name,region,seismic_score,cooling_score,grid_score,"
            "population_score,source,source_date,url\n"
            "s1,Test site,Lazio,0.2,0.8,0.7,0.3,Test site source,2026-01-01,"
            "https://example.com/site\n"
        )
    return directory
