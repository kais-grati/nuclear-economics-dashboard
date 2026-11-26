from __future__ import annotations

import math

import numpy as np
import pytest
from hypothesis import given, settings
from hypothesis import strategies as st
from scipy.stats import norm

from engine.breakeven import calculate_breakevens
from engine.cashflow import evaluate_deterministic
from engine.models import Case
from engine.resolve import resolve_case
from engine.sampling import sample_inputs


def _zero_cost_overrides(**extra: float) -> dict[str, float]:
    overrides = {
        "development_cost_eur_kw": 0.0,
        "fixed_om_eur_kw_yr": 0.0,
        "variable_om_eur_mwh": 0.0,
        "fuel_eur_mwh": 0.0,
        "decommissioning_eur_kw": 0.0,
        "siting_cost_multiplier": 1.0,
        "ramp_years": 0.0,
        "capacity_factor": 0.90,
        "overnight_cost_eur_kw": 4000.0,
        "build_time_years": 5.0,
        "licensing_time_years": 2.0,
        "capacity_mwe": 1000.0,
        "discount_rate": 0.0,
    }
    overrides.update(extra)
    return overrides


def test_lcoe_golden_zero_discount(bundle):
    case = Case(preset="large_lwr", financing="merchant", price_scenario="central")
    resolved = resolve_case(bundle, case, _zero_cost_overrides())
    result = evaluate_deterministic(resolved)
    expected = 4000.0 * 1000.0 / (8760.0 * 0.90 * 60.0)
    assert float(result.lcoe_eur_mwh[0]) == pytest.approx(expected, rel=1e-9)


def test_npv_golden_zero_discount(bundle):
    case = Case(preset="large_lwr", financing="merchant", price_scenario="central")
    overrides = _zero_cost_overrides(discount_rate=0.0)
    resolved = resolve_case(bundle, case, overrides)
    result = evaluate_deterministic(resolved)
    energy_mwh = 1000.0 * 8760.0 * 0.90
    price_years = np.array([2026, 2035, 2060], dtype=float)
    prices = np.array([90.0, 94.5, 99.0], dtype=float)
    operations_start = 2026 + 2 + 5
    calendar_years = operations_start + np.arange(60)
    path = np.interp(calendar_years, price_years, prices)
    expected = float(np.sum(energy_mwh * 0.90 * path) - 4000.0 * 1000.0 * 1000.0)
    assert float(result.npv_eur[0]) == pytest.approx(expected, rel=1e-8)


def test_irr_reproduces_zero_npv(bundle):
    case = Case(preset="large_lwr", financing="merchant", price_scenario="central")
    resolved = resolve_case(bundle, case)
    result = evaluate_deterministic(resolved)
    irr = float(result.irr[0])
    assert np.isfinite(irr)
    years = np.arange(result.net_by_year.shape[1])
    npv = np.sum(result.net_by_year[0] / np.power(1.0 + irr, years))
    assert npv == pytest.approx(0.0, abs=1e-3 * max(1.0, abs(result.npv_eur[0])))


def test_peak_funding_is_non_negative_and_covers_worst_deficit(bundle):
    case = Case(preset="large_lwr", financing="merchant", price_scenario="central")
    resolved = resolve_case(bundle, case)
    result = evaluate_deterministic(resolved)
    cumulative = np.cumsum(result.net_by_year[0])
    assert float(result.peak_funding_eur[0]) == pytest.approx(max(0.0, -cumulative.min()))
    assert float(result.peak_funding_eur[0]) >= 0.0


def test_break_even_overnight_cost_is_exact(bundle):
    case = Case(
        preset="large_lwr",
        financing="merchant",
        price_scenario="central",
        target_price_eur_mwh=100.0,
    )
    resolved = resolve_case(bundle, case)
    breakevens = calculate_breakevens(resolved)
    cost_item = next(item for item in breakevens if item["driver"] == "overnight_cost_eur_kw")
    assert cost_item["status"] == "solved"
    cost_star = float(cost_item["value"])
    target = 100.0
    a = float(evaluate_deterministic(resolved).lcoe_a[0])
    b = float(evaluate_deterministic(resolved).lcoe_b[0])
    assert a + b * cost_star == pytest.approx(target, rel=1e-8)
    at_star = evaluate_deterministic(
        resolved, overrides={"overnight_cost_eur_kw": cost_star}
    )
    assert float(at_star.lcoe_eur_mwh[0]) == pytest.approx(target, rel=2e-6)
    assert 0.0 <= float(cost_item["percentile"]) <= 1.0


def test_capital_recovery_cross_check_within_two_percent(bundle):
    case = Case(preset="large_lwr", financing="merchant", price_scenario="central")
    overrides = _zero_cost_overrides(
        build_time_years=0.02,
        licensing_time_years=0.02,
        discount_rate=0.06,
    )
    resolved = resolve_case(bundle, case, overrides)
    result = evaluate_deterministic(resolved)
    r = 0.06
    n = 60
    # Mid-period convention: 60 annual payments discounted at j + 0.5 years.
    annuity_mid = sum((1 + r) ** -(j + 0.5) for j in range(n))
    closed_form = 4000.0 * 1000.0 / (8760.0 * 0.90 * annuity_mid)
    engine = float(result.lcoe_eur_mwh[0])
    assert engine == pytest.approx(closed_form, rel=0.02)


def test_cost_linearity_constant(bundle):
    case = Case(preset="large_lwr", financing="merchant", price_scenario="central")
    resolved = resolve_case(bundle, case)
    first = evaluate_deterministic(resolved, overrides={"overnight_cost_eur_kw": 5000.0})
    second = evaluate_deterministic(resolved, overrides={"overnight_cost_eur_kw": 9000.0})
    delta = (float(second.lcoe_eur_mwh[0]) - float(first.lcoe_eur_mwh[0])) / 4000.0
    assert delta == pytest.approx(float(first.lcoe_b[0]), rel=1e-8)


def test_sampled_correlation_matches_target(bundle):
    case = Case(preset="large_lwr", financing="merchant", price_scenario="central")
    resolved = resolve_case(bundle, case)
    samples = sample_inputs(resolved, 8192, seed=7)
    observed = np.corrcoef(
        np.log(samples["overnight_cost_eur_kw"]),
        np.log(samples["build_time_years"]),
    )[0, 1]
    assert observed == pytest.approx(0.65, abs=0.08)
    observed_lic = np.corrcoef(
        np.log(samples["licensing_time_years"]),
        np.log(samples["build_time_years"]),
    )[0, 1]
    assert observed_lic == pytest.approx(0.35, abs=0.08)


@pytest.mark.slow
def test_percentiles_stable_across_seeds(bundle):
    case = Case(preset="large_lwr", financing="merchant", price_scenario="central")
    resolved = resolve_case(bundle, case)
    from engine.cashflow import evaluate_batch, inputs_from_samples

    medians = []
    for seed in (11, 12):
        samples = sample_inputs(resolved, 4096, seed=seed)
        batch = evaluate_batch(inputs_from_samples(resolved, samples, compute_irr=False))
        medians.append(float(np.median(batch.lcoe_eur_mwh)))
    assert medians[0] == pytest.approx(medians[1], rel=0.03)


@given(
    rate=st.floats(min_value=0.005, max_value=0.15),
)
@settings(max_examples=12, deadline=None)
def test_lcoe_monotonic_in_wacc(bundle, rate):
    case = Case(preset="large_lwr", financing="merchant", price_scenario="central")
    resolved = resolve_case(bundle, case)
    low = evaluate_deterministic(resolved, discount_rate=max(0.005, rate - 0.001))
    high = evaluate_deterministic(resolved, discount_rate=min(0.15, rate + 0.001))
    assert float(high.lcoe_eur_mwh[0]) > float(low.lcoe_eur_mwh[0])


@given(
    cost=st.floats(min_value=3000, max_value=14000),
)
@settings(max_examples=12, deadline=None)
def test_lcoe_monotonic_in_overnight_cost(bundle, cost):
    case = Case(preset="large_lwr", financing="merchant", price_scenario="central")
    resolved = resolve_case(bundle, case)
    low = evaluate_deterministic(resolved, overrides={"overnight_cost_eur_kw": cost})
    high = evaluate_deterministic(
        resolved, overrides={"overnight_cost_eur_kw": cost + 100}
    )
    assert float(high.lcoe_eur_mwh[0]) > float(low.lcoe_eur_mwh[0])


@given(
    build=st.floats(min_value=3.0, max_value=19.0),
)
@settings(max_examples=12, deadline=None)
def test_lcoe_monotonic_in_build_time(bundle, build):
    case = Case(preset="large_lwr", financing="merchant", price_scenario="central")
    resolved = resolve_case(bundle, case)
    low = evaluate_deterministic(resolved, overrides={"build_time_years": build})
    high = evaluate_deterministic(
        resolved, overrides={"build_time_years": build + 0.5}
    )
    assert float(high.lcoe_eur_mwh[0]) > float(low.lcoe_eur_mwh[0])


@given(
    cf=st.floats(min_value=0.4, max_value=0.95),
)
@settings(max_examples=12, deadline=None)
def test_lcoe_monotonic_in_capacity_factor(bundle, cf):
    case = Case(preset="large_lwr", financing="merchant", price_scenario="central")
    resolved = resolve_case(bundle, case)
    low = evaluate_deterministic(resolved, overrides={"capacity_factor": cf})
    high = evaluate_deterministic(
        resolved, overrides={"capacity_factor": cf + 0.01}
    )
    assert float(high.lcoe_eur_mwh[0]) < float(low.lcoe_eur_mwh[0])


@given(
    rate=st.floats(min_value=0.02, max_value=0.15),
)
@settings(max_examples=12, deadline=None)
def test_npv_decreases_as_wacc_rises(bundle, rate):
    case = Case(preset="large_lwr", financing="merchant", price_scenario="central")
    resolved = resolve_case(bundle, case)
    # A conventional profile has its first outflow at t≈0; delayed first outflows can
    # legitimately produce a non-monotonic NPV as the discount rate approaches infinity.
    immediate = {"build_time_years": 0.05, "licensing_time_years": 0.05}
    low = evaluate_deterministic(
        resolved,
        overrides=immediate,
        discount_rate=max(0.005, rate - 0.005),
    )
    high = evaluate_deterministic(
        resolved,
        overrides=immediate,
        discount_rate=min(0.2, rate + 0.005),
    )
    assert float(high.npv_eur[0]) < float(low.npv_eur[0])


def test_cost_percentile_matches_lognormal_formula(bundle):
    case = Case(
        preset="large_lwr",
        financing="merchant",
        price_scenario="central",
        target_price_eur_mwh=90.0,
    )
    resolved = resolve_case(bundle, case)
    breakevens = calculate_breakevens(resolved)
    cost_item = next(item for item in breakevens if item["driver"] == "overnight_cost_eur_kw")
    value = float(cost_item["value"])
    parameter = resolved.parameters["overnight_cost_eur_kw"]
    expected = norm.cdf((math.log(value) - math.log(parameter.median)) / parameter.sigma_log)
    assert float(cost_item["percentile"]) == pytest.approx(expected, rel=1e-9)
