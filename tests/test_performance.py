from __future__ import annotations

import time

import pytest

from engine.models import Case, RunRequest
from engine.orchestrator import run_case


@pytest.mark.slow
def test_default_monte_carlo_under_three_seconds(bundle):
    request = RunRequest(
        case=Case(preset="large_lwr", financing="merchant", price_scenario="central"),
        seed=42,
        n_samples=10_000,
        include_sensitivity=True,
        include_heatmaps=True,
    )
    started = time.perf_counter()
    result = run_case(bundle, request)
    elapsed = time.perf_counter() - started
    assert result["meta"]["n_samples"] == 10_000
    assert elapsed < 3.0, f"full 10,000-path run took {elapsed:.2f}s"
