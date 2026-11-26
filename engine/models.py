"""Typed domain model. Data enters here; nothing in this module performs I/O."""

from __future__ import annotations

from datetime import date
from enum import StrEnum
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator


class Tag(StrEnum):
    MEASURED = "M"
    REFERENCE = "R"
    ASSUMED = "A"


class DataStatus(StrEnum):
    SOURCED = "sourced"
    PLACEHOLDER = "placeholder"


class LocalizedText(BaseModel):
    model_config = ConfigDict(extra="forbid")

    en: str
    it: str


class Parameter(BaseModel):
    """One input with value, unit and full provenance.

    A parameter is either fixed (``value``) or uncertain (``distribution`` plus the
    parameters of that distribution). The distribution is used only by the Monte Carlo
    layer; deterministic calculations use the median of the distribution.
    """

    model_config = ConfigDict(extra="forbid")

    unit: str
    tag: Tag
    status: DataStatus = DataStatus.SOURCED
    source: str
    source_date: date
    url: str | None = None
    notes: str | None = None
    sample_size: int | None = Field(default=None, ge=0)
    distribution: Literal["fixed", "lognormal", "normal", "triangular", "beta"] | None = None

    # fixed
    value: float | None = None

    # lognormal
    median: float | None = None
    sigma_log: float | None = Field(default=None, ge=0)

    # normal
    mean: float | None = None
    sd: float | None = Field(default=None, ge=0)

    # triangular
    low: float | None = None
    mode: float | None = None
    high: float | None = None

    # beta, parameterised by mean and sd (converted to alpha/beta at simulation time)
    beta_alpha: float | None = Field(default=None, gt=0)
    beta_beta: float | None = Field(default=None, gt=0)

    # Bounds applied to sampled values
    min_value: float | None = None
    max_value: float | None = None

    @model_validator(mode="after")
    def validate_distribution(self) -> Self:
        kind = self.kind
        if kind == "fixed" and self.value is None:
            raise ValueError("fixed parameter requires 'value'")
        if kind == "lognormal":
            if self.median is None or self.sigma_log is None:
                raise ValueError("lognormal parameter requires 'median' and 'sigma_log'")
            if self.median <= 0:
                raise ValueError("lognormal median must be positive")
        if kind == "normal" and (self.mean is None or self.sd is None):
            raise ValueError("normal parameter requires 'mean' and 'sd'")
        if kind == "triangular":
            if self.low is None or self.mode is None or self.high is None:
                raise ValueError("triangular parameter requires 'low', 'mode' and 'high'")
            if not self.low <= self.mode <= self.high:
                raise ValueError("triangular requires low <= mode <= high")
        if (
            kind == "beta"
            and (self.mean is None or self.sd is None)
            and (self.beta_alpha is None or self.beta_beta is None)
        ):
            raise ValueError("beta parameter requires mean/sd or beta_alpha/beta_beta")
        if (
            self.min_value is not None
            and self.max_value is not None
            and self.min_value > self.max_value
        ):
            raise ValueError("min_value must not exceed max_value")
        return self

    @property
    def kind(self) -> Literal["fixed", "lognormal", "normal", "triangular", "beta"]:
        if self.distribution is not None:
            return self.distribution
        if self.value is not None:
            return "fixed"
        if self.median is not None and self.sigma_log is not None:
            return "lognormal"
        if self.low is not None and self.mode is not None and self.high is not None:
            return "triangular"
        if self.mean is not None and self.sd is not None:
            return "normal"
        return "fixed"

    @property
    def central(self) -> float:
        """Deterministic point value: median for uncertain parameters."""
        kind = self.kind
        if kind == "fixed":
            assert self.value is not None
            return self.value
        if kind == "lognormal":
            assert self.median is not None
            return self.median
        if kind == "normal":
            assert self.mean is not None
            return self.mean
        if kind == "beta":
            if self.mean is not None:
                return self.mean
            assert self.beta_alpha is not None and self.beta_beta is not None
            return self.beta_alpha / (self.beta_alpha + self.beta_beta)
        if kind == "triangular":
            # Median of a triangular distribution (closed form, but the mode is close
            # enough for a deterministic point; use the exact median here).
            a, c, b = self.low, self.mode, self.high
            assert a is not None and c is not None and b is not None
            if b == a:
                return a
            f_mode = (c - a) / (b - a)
            if f_mode >= 0.5:
                return float(a + ((b - a) * (c - a) / 2) ** 0.5)
            return float(b - ((b - a) * (b - c) / 2) ** 0.5)
        raise AssertionError("unreachable")

    def with_central(self, value: float) -> Parameter:
        """Return a copy with its central value overridden, retaining uncertainty width."""
        updated = self.model_copy(deep=True)
        if value <= 0 and updated.kind in {"lognormal", "beta"}:
            raise ValueError("Override must be positive for this distribution")
        if updated.kind == "fixed":
            updated.value = value
        elif updated.kind == "lognormal":
            updated.median = value
        elif updated.kind == "normal":
            updated.mean = value
        elif updated.kind == "triangular":
            # Preserve the relative shape around the original mode.
            assert self.low is not None and self.mode is not None and self.high is not None
            old = self.central
            delta = value - old
            updated.low = self.low + delta
            updated.mode = self.mode + delta
            updated.high = self.high + delta
        elif updated.kind == "beta":
            updated.mean = value
        return updated

    @property
    def is_placeholder(self) -> bool:
        return self.status is DataStatus.PLACEHOLDER


class SpendProfile(BaseModel):
    model_config = ConfigDict(extra="forbid")

    unit: str = "share of construction cost"
    fractions: list[Annotated[float, Field(ge=0, le=1)]]
    tag: Tag = Tag.REFERENCE
    status: DataStatus = DataStatus.SOURCED
    source: str
    source_date: date
    url: str | None = None
    notes: str | None = None

    @model_validator(mode="after")
    def validate_sum(self) -> Self:
        if not self.fractions or abs(sum(self.fractions) - 1.0) > 0.01:
            raise ValueError("spend profile fractions must sum to 1")
        total = sum(self.fractions)
        self.fractions = [x / total for x in self.fractions]
        return self


class ReferenceClass(BaseModel):
    model_config = ConfigDict(extra="forbid")

    key: str
    name: LocalizedText
    sample_size: int = Field(ge=0)
    source: str
    source_date: date
    url: str | None = None
    notes: str | None = None


class TechnologyPreset(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: LocalizedText
    short_name: LocalizedText
    description: LocalizedText
    reference_class: ReferenceClass
    capacity_mwe: Parameter
    units: Parameter
    lifetime_years: Parameter
    overnight_cost_eur_kw: Parameter
    build_time_years: Parameter
    licensing_time_years: Parameter
    development_cost_eur_kw: Parameter
    capacity_factor: Parameter
    ramp_years: Parameter
    ramp_start_fraction: Parameter
    fixed_om_eur_kw_yr: Parameter
    variable_om_eur_mwh: Parameter
    fuel_eur_mwh: Parameter
    decommissioning_eur_kw: Parameter
    spend_profile: SpendProfile
    siting_cost_multiplier: Parameter
    warnings: list[LocalizedText] = Field(default_factory=list)

    @property
    def uncertain_parameters(self) -> dict[str, Parameter]:
        return {
            "overnight_cost_eur_kw": self.overnight_cost_eur_kw,
            "build_time_years": self.build_time_years,
            "licensing_time_years": self.licensing_time_years,
            "capacity_factor": self.capacity_factor,
            "fixed_om_eur_kw_yr": self.fixed_om_eur_kw_yr,
            "variable_om_eur_mwh": self.variable_om_eur_mwh,
            "fuel_eur_mwh": self.fuel_eur_mwh,
            "decommissioning_eur_kw": self.decommissioning_eur_kw,
        }


class FinancingPreset(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: LocalizedText
    description: LocalizedText
    debt_share: Parameter
    cost_debt: Parameter
    cost_equity: Parameter
    tax_rate: Parameter

    @property
    def wacc(self) -> float:
        wd = self.debt_share.central
        return wd * self.cost_debt.central * (1 - self.tax_rate.central) + (
            1 - wd
        ) * self.cost_equity.central


class PricePoint(BaseModel):
    model_config = ConfigDict(extra="forbid")

    year: int = Field(ge=2020, le=2200)
    price_eur_mwh: float = Field(ge=-500)


class PriceScenario(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: LocalizedText
    description: LocalizedText
    prices: list[PricePoint]
    capture_rate: Parameter
    capacity_value_eur_kw_yr: Parameter
    carbon_price_eur_t: Parameter | None = None

    @model_validator(mode="after")
    def has_prices(self) -> Self:
        if len(self.prices) < 2:
            raise ValueError("a price scenario needs at least two points")
        if sorted(p.year for p in self.prices) != [p.year for p in self.prices]:
            raise ValueError("price points must be sorted by year")
        return self


class AlternativeAssumptions(BaseModel):
    model_config = ConfigDict(extra="forbid")

    label: LocalizedText
    lcoe_eur_mwh: Parameter
    firming_adder_eur_mwh: Parameter
    emission_factor_t_per_mwh: Parameter
    nuclear_emission_factor_t_per_mwh: Parameter
    note: LocalizedText


class SiteRecord(BaseModel):
    """Screening context only. Site scores do not move the financial model in v1."""

    model_config = ConfigDict(extra="forbid")

    site_id: str
    name: str
    region: str
    seismic_score: float = Field(ge=0, le=1)
    cooling_score: float = Field(ge=0, le=1)
    grid_score: float = Field(ge=0, le=1)
    population_score: float = Field(ge=0, le=1)
    source: str
    source_date: date
    url: str | None = None


class SimulationSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rho_cost_build: Parameter
    rho_licensing_build: Parameter
    rho_cost_licensing: Parameter
    default_seed: int = 42
    default_samples: int = Field(default=10_000, ge=100)
    fast_samples: int = Field(default=5_000, ge=100)
    high_precision_samples: int = Field(default=50_000, ge=100)
    default_target_price_eur_mwh: Parameter
    sobol_base_samples: int = Field(default=128, ge=16)
    confidence_threshold_a_share: float = Field(default=0.5, gt=0, lt=1)

    @model_validator(mode="after")
    def correlations_in_range(self) -> Self:
        for name in ("rho_cost_build", "rho_licensing_build", "rho_cost_licensing"):
            value = getattr(self, name).central
            if not -0.99 <= value <= 0.99:
                raise ValueError(f"{name} must be in (-1, 1)")
        return self


class DataBundle(BaseModel):
    model_config = ConfigDict(extra="forbid")

    data_version: str
    price_year: int = 2026
    currency: str = "EUR"
    released: date
    technologies: list[TechnologyPreset]
    financings: list[FinancingPreset]
    price_scenarios: list[PriceScenario]
    simulation: SimulationSettings
    alternative: AlternativeAssumptions

    @model_validator(mode="after")
    def unique_ids(self) -> Self:
        for collection, name in (
            (self.technologies, "technology"),
            (self.financings, "financing"),
            (self.price_scenarios, "price scenario"),
        ):
            ids = [item.id for item in collection]
            if len(ids) != len(set(ids)):
                raise ValueError(f"duplicate {name} id")
        return self

    def technology(self, preset_id: str) -> TechnologyPreset:
        for preset in self.technologies:
            if preset.id == preset_id:
                return preset
        raise KeyError(f"unknown technology preset: {preset_id}")

    def financing(self, preset_id: str) -> FinancingPreset:
        for preset in self.financings:
            if preset.id == preset_id:
                return preset
        raise KeyError(f"unknown financing preset: {preset_id}")

    def price_scenario(self, scenario_id: str) -> PriceScenario:
        for scenario in self.price_scenarios:
            if scenario.id == scenario_id:
                return scenario
        raise KeyError(f"unknown price scenario: {scenario_id}")


class Case(BaseModel):
    model_config = ConfigDict(extra="forbid")

    preset: str
    financing: str
    price_scenario: str
    target_price_eur_mwh: float | None = Field(default=None, gt=0)


class RunRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    case: Case
    overrides: dict[str, float] = Field(default_factory=dict)
    seed: int = 42
    n_samples: int = Field(default=10_000, ge=200, le=100_000)
    include_sensitivity: bool = True
    include_heatmaps: bool = True

    @model_validator(mode="after")
    def finite_overrides(self) -> Self:
        for key, value in self.overrides.items():
            if value != value or abs(value) == float("inf"):
                raise ValueError(f"override {key} must be finite")
        return self


EDITABLE_KEYS: tuple[str, ...] = (
    "capacity_mwe",
    "units",
    "lifetime_years",
    "overnight_cost_eur_kw",
    "build_time_years",
    "licensing_time_years",
    "development_cost_eur_kw",
    "capacity_factor",
    "ramp_years",
    "fixed_om_eur_kw_yr",
    "variable_om_eur_mwh",
    "fuel_eur_mwh",
    "decommissioning_eur_kw",
    "siting_cost_multiplier",
    "debt_share",
    "cost_debt",
    "cost_equity",
    "discount_rate",
    "target_price_eur_mwh",
    "capture_rate",
    "capacity_value_eur_kw_yr",
)
