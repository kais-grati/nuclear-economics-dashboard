"""Vectorised annual cash-flow engine with monthly-compounded discounting.

Cash flows are aggregated into annual buckets for tractability, but discounting is
performed on a monthly-compounded basis at the middle of each annual payment window.
Construction and licensing expenditure are spread over their respective phases using
an explicit S-curve / equal-payment schedule. All values are real 2026 EUR.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

from engine.distributions import quantile
from engine.models import Parameter
from engine.resolve import ResolvedCase
from engine.sampling import deterministic_inputs


@dataclass
class CashflowInputs:
    capacity_mw: np.ndarray
    lifetime_years: int
    overnight_cost_eur_kw: np.ndarray
    build_time_years: np.ndarray
    licensing_time_years: np.ndarray
    development_cost_eur_kw: np.ndarray
    capacity_factor: np.ndarray
    ramp_years: np.ndarray
    ramp_start_fraction: np.ndarray
    fixed_om_eur_kw_yr: np.ndarray
    variable_om_eur_mwh: np.ndarray
    fuel_eur_mwh: np.ndarray
    decommissioning_eur_kw: np.ndarray
    siting_cost_multiplier: np.ndarray
    discount_rate: np.ndarray
    capture_rate: float
    capacity_value_eur_kw_yr: float
    price_years: np.ndarray
    prices: np.ndarray
    spend_profile: np.ndarray
    start_year: int
    keep_series: bool = False
    compute_irr: bool = True

    @property
    def n_samples(self) -> int:
        return int(self.capacity_mw.shape[0])

    def __post_init__(self) -> None:
        n = self.capacity_mw.shape[0]
        if n == 0:
            raise ValueError("at least one sample is required")
        for name in (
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
            "discount_rate",
        ):
            if getattr(self, name).shape != (n,):
                raise ValueError(f"{name} must have shape ({n},)")
        if not self.prices.size or not self.price_years.size:
            raise ValueError("price path is required")


@dataclass
class BatchResult:
    lcoe_eur_mwh: np.ndarray
    npv_eur: np.ndarray
    irr: np.ndarray
    peak_funding_eur: np.ndarray
    capex_pv: np.ndarray
    development_pv: np.ndarray
    opex_pv: np.ndarray
    decommissioning_pv: np.ndarray
    energy_pv: np.ndarray
    revenue_pv: np.ndarray
    lcoe_a: np.ndarray
    lcoe_b: np.ndarray
    net_by_year: np.ndarray
    annual_energy_mwh: np.ndarray
    ops_start_year: np.ndarray
    years: np.ndarray
    series: dict[str, np.ndarray] = field(default_factory=dict)
    phases: list[dict[str, object]] = field(default_factory=list)


def _year_average_discount(rate: np.ndarray, start_time_years: np.ndarray) -> np.ndarray:
    """PV factor for 12 equal monthly payments starting at ``start_time_years``.

    Monthly compounding: q = (1 + r) ** (1/12). Payments occur mid-month.
    """
    q = np.power(1.0 + rate[:, None], -1.0 / 12.0)
    first = 12.0 * start_time_years + 0.5
    q12 = np.power(q, 12.0)
    # sum_{j=0}^{11} q^(first + j) / 12; stable for q near 1.
    denom = np.where(np.abs(1.0 - q) < 1e-12, 1.0, 1.0 - q)
    geometric = np.where(
        np.abs(1.0 - q) < 1e-12,
        1.0,
        (1.0 - q12) / (12.0 * denom),
    )
    return np.power(q, first) * geometric


def _point_discount(rate: np.ndarray, time_years: np.ndarray) -> np.ndarray:
    """Monthly-compounded discount factor at a fractional time in years."""
    q = np.power(1.0 + rate[:, None], -1.0 / 12.0)
    return np.power(q, 12.0 * time_years)


def _construction_weights(
    build_time_years: np.ndarray,
    profile: np.ndarray,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Return annual S-curve weights, event times and a validity mask."""
    nb = np.maximum(1, np.ceil(build_time_years)).astype(int)
    max_nb = int(nb.max())
    k = np.arange(max_nb, dtype=float)
    nominal_cumulative = np.concatenate(([0.0], np.cumsum(profile)))
    nominal_fractions = np.linspace(0.0, 1.0, nominal_cumulative.size)
    relative_start = k[None, :] / nb[:, None]
    relative_end = (k[None, :] + 1.0) / nb[:, None]
    cumulative_start = np.interp(relative_start, nominal_fractions, nominal_cumulative)
    cumulative_end = np.interp(relative_end, nominal_fractions, nominal_cumulative)
    weights = np.maximum(cumulative_end - cumulative_start, 0.0)
    mask = k[None, :] < nb[:, None]
    weights = np.where(mask, weights, 0.0)
    weight_sum = weights.sum(axis=1, keepdims=True)
    weights = np.divide(weights, weight_sum, out=np.zeros_like(weights), where=weight_sum > 0)
    times = build_time_years[:, None] * ((k[None, :] + 0.5) / nb[:, None])
    return weights, times, mask


def _interpolate_prices(
    price_years: np.ndarray, prices: np.ndarray, query_years: np.ndarray
) -> np.ndarray:
    x = np.asarray(query_years, dtype=float)
    flat = x.ravel()
    idx = np.searchsorted(price_years, flat, side="right") - 1
    idx = np.clip(idx, 0, len(price_years) - 1)
    next_idx = np.clip(idx + 1, 0, len(price_years) - 1)
    x0 = price_years[idx]
    x1 = price_years[next_idx]
    y0 = prices[idx]
    y1 = prices[next_idx]
    width = np.where(x1 == x0, 1.0, x1 - x0)
    values = y0 + (y1 - y0) * (flat - x0) / width
    values = np.where(flat <= price_years[0], prices[0], values)
    values = np.where(flat >= price_years[-1], prices[-1], values)
    return np.asarray(values.reshape(x.shape), dtype=float)


def _scatter_years(
    target: np.ndarray, buckets: np.ndarray, values: np.ndarray
) -> None:
    """Add values into a (n, horizon) array, clipping out-of-range buckets."""
    n, horizon = target.shape
    sample_idx = np.arange(n)
    for column in range(buckets.shape[1]):
        bucket = buckets[:, column]
        valid = (bucket >= 0) & (bucket < horizon)
        if not valid.any():
            continue
        np.add.at(
            target,
            (sample_idx[valid], bucket[valid].astype(int)),
            values[valid, column],
        )


def _irr_vectorised(cashflows: np.ndarray) -> np.ndarray:
    """Find the IRR of a conventional annual cash-flow profile by vectorised bisection."""
    n, horizon = cashflows.shape
    years = np.arange(horizon, dtype=float)
    if horizon < 2 or not np.any(cashflows > 0) or not np.any(cashflows < 0):
        return np.full(n, np.nan)

    def npv(rate: np.ndarray) -> np.ndarray:
        factors = np.power(1.0 + rate[:, None], -years[None, :])
        return np.sum(cashflows * factors, axis=1)

    low = np.full(n, -0.95)
    high = np.full(n, 10.0)
    f_low = npv(low)
    f_high = npv(high)
    valid = (
        np.isfinite(f_low)
        & np.isfinite(f_high)
        & (f_low > 0)
        & (f_high < 0)
    )
    result = np.full(n, np.nan)
    if not valid.any():
        return result
    lo = low[valid].copy()
    hi = high[valid].copy()
    flows = cashflows[valid]
    for _ in range(60):
        mid = 0.5 * (lo + hi)
        factors = np.power(1.0 + mid[:, None], -years[None, :])
        value = np.sum(flows * factors, axis=1)
        positive = value > 0
        lo = np.where(positive, mid, lo)
        hi = np.where(positive, hi, mid)
    root = 0.5 * (lo + hi)
    result[valid] = root
    return result


def evaluate_batch(inputs: CashflowInputs) -> BatchResult:
    n = inputs.n_samples
    capacity_kw = inputs.capacity_mw * 1000.0
    lifetime = int(inputs.lifetime_years)
    if lifetime <= 0:
        raise ValueError("lifetime must be positive")
    rate = inputs.discount_rate

    # Licensing and development expenditure: equal annual payments, smoothed to months.
    lic_nb = np.maximum(1, np.ceil(inputs.licensing_time_years)).astype(int)
    max_lic_nb = int(lic_nb.max())
    lic_k = np.arange(max_lic_nb, dtype=float)
    lic_times = inputs.licensing_time_years[:, None] * (
        (lic_k[None, :] + 0.5) / lic_nb[:, None]
    )
    lic_mask = lic_k[None, :] < lic_nb[:, None]
    development_total = inputs.development_cost_eur_kw * capacity_kw
    development_amount = np.where(
        lic_mask,
        development_total[:, None] / lic_nb[:, None],
        0.0,
    )
    development_df = _point_discount(rate, lic_times)
    development_pv = np.sum(development_amount * development_df * lic_mask, axis=1)
    lic_buckets = np.floor(lic_times + 0.5).astype(int)

    # Construction: S-curve annual weights with continuous build duration.
    weights, build_times_relative, build_mask = _construction_weights(
        inputs.build_time_years, inputs.spend_profile
    )
    construction_times = inputs.licensing_time_years[:, None] + build_times_relative
    capex_total = (
        inputs.overnight_cost_eur_kw
        * capacity_kw
        * inputs.siting_cost_multiplier
    )
    capex_amount = capex_total[:, None] * weights
    construction_df = _point_discount(rate, construction_times)
    capex_pv = np.sum(capex_amount * construction_df * build_mask, axis=1)
    construction_buckets = np.floor(construction_times + 0.5).astype(int)

    # Operations.
    years_idx = np.arange(lifetime, dtype=float)
    ops_start = inputs.licensing_time_years + inputs.build_time_years
    ops_start_times = ops_start[:, None] + years_idx[None, :]
    ops_df = _year_average_discount(rate, ops_start_times)
    ops_midyears = np.floor(ops_start_times + 0.5)
    calendar_years = inputs.start_year + ops_midyears
    prices = _interpolate_prices(inputs.price_years, inputs.prices, calendar_years)

    if inputs.ramp_years.ndim != 1:
        raise ValueError("ramp_years must be one-dimensional")
    ramp_denominator = np.where(inputs.ramp_years > 0, inputs.ramp_years, 1.0)
    ramp_fraction = np.clip(
        (years_idx[None, :] + 1.0) / ramp_denominator[:, None],
        0.0,
        1.0,
    )
    ramp_fraction = np.where(inputs.ramp_years[:, None] > 0, ramp_fraction, 1.0)
    cf = inputs.ramp_start_fraction[:, None] + (
        inputs.capacity_factor[:, None] - inputs.ramp_start_fraction[:, None]
    ) * ramp_fraction
    cf = np.clip(cf, 0.0, 0.99)
    energy = inputs.capacity_mw[:, None] * 8760.0 * cf

    revenue = (
        energy * inputs.capture_rate * prices
        + inputs.capacity_value_eur_kw_yr * capacity_kw[:, None]
    )
    opex = (
        inputs.fixed_om_eur_kw_yr[:, None] * capacity_kw[:, None]
        + (inputs.variable_om_eur_mwh[:, None] + inputs.fuel_eur_mwh[:, None]) * energy
    )

    decom_total = inputs.decommissioning_eur_kw * capacity_kw
    with np.errstate(divide="ignore", invalid="ignore", over="ignore"):
        growth = np.power(1.0 + rate, lifetime) - 1.0
        sink = np.where(np.abs(growth) > 1e-9, decom_total * rate / growth, decom_total / lifetime)
    decom_annual = np.repeat(sink[:, None], lifetime, axis=1)
    net_ops = revenue - opex - decom_annual

    energy_pv = np.sum(energy * ops_df, axis=1)
    revenue_pv = np.sum(revenue * ops_df, axis=1)
    opex_pv = np.sum(opex * ops_df, axis=1)
    decommissioning_pv = np.sum(decom_annual * ops_df, axis=1)
    total_cost_pv = capex_pv + development_pv + opex_pv + decommissioning_pv
    with np.errstate(divide="ignore", invalid="ignore"):
        lcoe = total_cost_pv / energy_pv
        lcoe_a = (total_cost_pv - capex_pv) / energy_pv
        lcoe_b = np.divide(
            capex_pv,
            inputs.overnight_cost_eur_kw * energy_pv,
            out=np.zeros_like(lcoe),
            where=(inputs.overnight_cost_eur_kw > 0) & (energy_pv > 0),
        )
    npv = revenue_pv - total_cost_pv

    horizon = int(
        max(
            (np.floor(ops_start_times + 0.5).astype(int).max(initial=0) + 1),
            (construction_buckets.max(initial=0) + 1),
            (lic_buckets.max(initial=0) + 1),
        )
    )
    horizon = max(horizon, 2)
    net_by_year = np.zeros((n, horizon), dtype=float)
    _scatter_years(net_by_year, lic_buckets, -development_amount)
    _scatter_years(net_by_year, construction_buckets, -capex_amount)
    _scatter_years(net_by_year, np.floor(ops_start_times + 0.5).astype(int), net_ops)

    cumulative = np.cumsum(net_by_year, axis=1)
    peak_funding = np.maximum(0.0, -cumulative.min(axis=1))
    irr = _irr_vectorised(net_by_year) if inputs.compute_irr else np.full(n, np.nan)

    series: dict[str, np.ndarray] = {}
    if inputs.keep_series:
        capex_by_year = np.zeros((n, horizon), dtype=float)
        development_by_year = np.zeros((n, horizon), dtype=float)
        revenue_by_year = np.zeros((n, horizon), dtype=float)
        opex_by_year = np.zeros((n, horizon), dtype=float)
        _scatter_years(capex_by_year, construction_buckets, capex_amount)
        _scatter_years(development_by_year, lic_buckets, development_amount)
        _scatter_years(revenue_by_year, np.floor(ops_start_times + 0.5).astype(int), revenue)
        _scatter_years(
            opex_by_year,
            np.floor(ops_start_times + 0.5).astype(int),
            opex + decom_annual,
        )
        series = {
            "revenue": revenue_by_year[0],
            "opex": opex_by_year[0],
            "capex": capex_by_year[0] + development_by_year[0],
            "net": net_by_year[0],
            "cumulative": np.cumsum(net_by_year[0]),
        }

    start_year_central = float(np.median(ops_start))
    phases = [
        {
            "key": "licensing",
            "start_year": float(inputs.start_year),
            "end_year": float(inputs.start_year + np.median(inputs.licensing_time_years)),
        },
        {
            "key": "construction",
            "start_year": float(inputs.start_year + np.median(inputs.licensing_time_years)),
            "end_year": float(inputs.start_year + start_year_central),
        },
        {
            "key": "operation",
            "start_year": float(inputs.start_year + start_year_central),
            "end_year": float(inputs.start_year + start_year_central + lifetime),
        },
        {
            "key": "decommissioning",
            "start_year": float(inputs.start_year + start_year_central + lifetime),
            "end_year": float(inputs.start_year + start_year_central + lifetime + 2),
        },
    ]

    return BatchResult(
        lcoe_eur_mwh=lcoe,
        npv_eur=npv,
        irr=irr,
        peak_funding_eur=peak_funding,
        capex_pv=capex_pv,
        development_pv=development_pv,
        opex_pv=opex_pv,
        decommissioning_pv=decommissioning_pv,
        energy_pv=energy_pv,
        revenue_pv=revenue_pv,
        lcoe_a=lcoe_a,
        lcoe_b=lcoe_b,
        net_by_year=net_by_year,
        annual_energy_mwh=energy,
        ops_start_year=inputs.start_year + ops_start,
        years=np.arange(horizon, dtype=int) + inputs.start_year,
        series=series,
        phases=phases,
    )


def inputs_from_samples(
    resolved: ResolvedCase,
    samples: dict[str, np.ndarray],
    *,
    discount_rate: np.ndarray | None = None,
    keep_series: bool = False,
    overrides: dict[str, float] | None = None,
    compute_irr: bool = True,
) -> CashflowInputs:
    """Assemble engine inputs from a resolved case and sampled or fixed inputs."""
    values = resolved.values
    overrides = overrides or {}
    n = len(next(iter(samples.values())))

    def sampled(key: str) -> np.ndarray:
        if key in overrides:
            return np.full(n, overrides[key], dtype=float)
        if key in samples:
            return np.asarray(samples[key], dtype=float)
        return np.full(n, values[key], dtype=float)

    if discount_rate is None:
        if "discount_rate" in overrides:
            discount_rate = np.full(n, overrides["discount_rate"], dtype=float)
        elif "debt_share" in overrides or "cost_debt" in overrides or "cost_equity" in overrides:
            wd = overrides.get("debt_share", values["debt_share"])
            rd = overrides.get("cost_debt", values["cost_debt"])
            re = overrides.get("cost_equity", values["cost_equity"])
            tax = resolved.financing.tax_rate.central
            discount_rate = np.full(n, wd * rd * (1 - tax) + (1 - wd) * re)
        else:
            discount_rate = np.full(n, resolved.discount_rate, dtype=float)
    else:
        discount_rate = np.asarray(discount_rate, dtype=float)
        if discount_rate.shape != (n,):
            discount_rate = np.full(n, float(discount_rate))

    capacity_mwe = sampled("capacity_mwe") if "capacity_mwe" in samples else np.full(
        n, values["capacity_mwe"]
    )
    units = np.full(n, values["units"])
    if "capacity_mwe" in overrides:
        capacity_mwe = np.full(n, overrides["capacity_mwe"])
    if "units" in overrides:
        units = np.full(n, round(overrides["units"]))
    capacity_mw = capacity_mwe * units

    capture_rate = overrides.get("capture_rate", resolved.price_scenario.capture_rate.central)
    capacity_value = overrides.get(
        "capacity_value_eur_kw_yr",
        resolved.price_scenario.capacity_value_eur_kw_yr.central,
    )
    price_years = np.array([point.year for point in resolved.price_scenario.prices], dtype=float)
    prices = np.array([point.price_eur_mwh for point in resolved.price_scenario.prices], dtype=float)

    return CashflowInputs(
        capacity_mw=capacity_mw,
        lifetime_years=int(round(overrides.get("lifetime_years", values["lifetime_years"]))),
        overnight_cost_eur_kw=sampled("overnight_cost_eur_kw"),
        build_time_years=sampled("build_time_years"),
        licensing_time_years=sampled("licensing_time_years"),
        development_cost_eur_kw=sampled("development_cost_eur_kw"),
        capacity_factor=sampled("capacity_factor"),
        ramp_years=sampled("ramp_years"),
        ramp_start_fraction=sampled("ramp_start_fraction"),
        fixed_om_eur_kw_yr=sampled("fixed_om_eur_kw_yr"),
        variable_om_eur_mwh=sampled("variable_om_eur_mwh"),
        fuel_eur_mwh=sampled("fuel_eur_mwh"),
        decommissioning_eur_kw=sampled("decommissioning_eur_kw"),
        siting_cost_multiplier=sampled("siting_cost_multiplier"),
        discount_rate=discount_rate,
        capture_rate=float(capture_rate),
        capacity_value_eur_kw_yr=float(capacity_value),
        price_years=price_years,
        prices=prices,
        spend_profile=np.array(resolved.technology.spend_profile.fractions, dtype=float),
        start_year=resolved.bundle.price_year,
        keep_series=keep_series,
        compute_irr=compute_irr,
    )


def evaluate_deterministic(
    resolved: ResolvedCase,
    *,
    overrides: dict[str, float] | None = None,
    discount_rate: float | None = None,
    keep_series: bool = False,
    compute_irr: bool = True,
) -> BatchResult:
    samples = deterministic_inputs(resolved)
    if overrides:
        for key, value in overrides.items():
            if key in samples:
                samples[key] = np.array([value], dtype=float)
    rate = None if discount_rate is None else np.array([discount_rate], dtype=float)
    inputs = inputs_from_samples(
        resolved,
        samples,
        discount_rate=rate,
        keep_series=keep_series,
        overrides=overrides,
        compute_irr=compute_irr,
    )
    return evaluate_batch(inputs)


def sample_parameter_quantile(param: Parameter, q: float) -> float:
    """Convenience wrapper used by tornado and break-even code."""
    return float(quantile(param, q))
