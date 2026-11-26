"""One-at-a-time tornado and Saltelli/Sobol global sensitivity."""

from __future__ import annotations

from typing import cast

import numpy as np
from SALib.analyze import sobol as sobol_analyze
from SALib.sample import sobol as sobol_sample

from engine.cashflow import evaluate_batch, evaluate_deterministic, inputs_from_samples
from engine.distributions import p10_p90, quantile
from engine.labels import INPUT_LABELS, SAMPLED_KEYS
from engine.models import Tag
from engine.resolve import ResolvedCase
from engine.sampling import sample_independent_design


def tornado(resolved: ResolvedCase) -> list[dict[str, object]]:
    base = float(evaluate_deterministic(resolved, compute_irr=False).npv_eur[0] / 1e6)
    items: list[dict[str, object]] = []
    for key in SAMPLED_KEYS:
        parameter = resolved.parameters[key]
        if parameter.kind == "fixed":
            continue
        low_value, high_value = p10_p90(parameter)
        low = float(
            evaluate_deterministic(
                resolved,
                overrides={key: low_value},
                compute_irr=False,
            ).npv_eur[0]
            / 1e6
        )
        high = float(
            evaluate_deterministic(
                resolved,
                overrides={key: high_value},
                compute_irr=False,
            ).npv_eur[0]
            / 1e6
        )
        items.append(
            {
                "key": key,
                "label": INPUT_LABELS[key].model_dump(),
                "low": low,
                "high": high,
                "base": base,
                "impact": float(abs(high - low)),
                "tag": parameter.tag.value,
                "unit": "EUR_2026_million",
                "p10_value": low_value,
                "p90_value": high_value,
            }
        )
    return sorted(items, key=lambda item: cast(float, item["impact"]), reverse=True)


def sobol_sensitivity(
    resolved: ResolvedCase,
    seed: int | None = None,
) -> tuple[list[dict[str, object]], list[dict[str, object]]]:
    """Return first/total-order Sobol results and variance share by confidence tag.

    Correlated sampling is used for the Monte Carlo distribution; Sobol indices are
    calculated on an independent Saltelli design and are therefore an approximation
    when inputs are correlated. This caveat is disclosed in Methods.
    """
    parameters = resolved.sampled_parameters
    names = list(SAMPLED_KEYS)
    problem = {
        "num_vars": len(names),
        "names": names,
        "bounds": [[0.0, 1.0] for _ in names],
    }
    base_n = resolved.bundle.simulation.sobol_base_samples
    try:
        design = sobol_sample.sample(
            problem,
            base_n,
            calc_second_order=False,
            seed=seed if seed is not None else 0,
        )
    except TypeError:  # older SALib signatures
        design = sobol_sample.sample(problem, base_n, calc_second_order=False)
    samples = sample_independent_design(parameters, design)
    inputs = inputs_from_samples(
        resolved,
        samples,
        keep_series=False,
        compute_irr=False,
    )
    outputs = evaluate_batch(inputs).npv_eur
    analysis = sobol_analyze.analyze(
        problem,
        outputs,
        calc_second_order=False,
        print_to_console=False,
        seed=seed,
    )
    first = np.nan_to_num(np.asarray(analysis["S1"], dtype=float), nan=0.0)
    total = np.nan_to_num(np.asarray(analysis["ST"], dtype=float), nan=0.0)
    items: list[dict[str, object]] = [
        {
            "key": key,
            "label": INPUT_LABELS[key].model_dump(),
            "first_order": max(0.0, float(first[index])),
            "total_order": max(0.0, float(total[index])),
            "tag": parameters[key].tag.value,
        }
        for index, key in enumerate(names)
    ]
    denominator = float(np.sum(np.maximum(total, 0.0)))
    shares: dict[str, float] = {tag.value: 0.0 for tag in Tag}
    if denominator > 0:
        for index, key in enumerate(names):
            shares[parameters[key].tag.value] += max(0.0, float(total[index])) / denominator
    share_payload: list[dict[str, object]] = [
        {"tag": tag.value, "share": shares[tag.value]}
        for tag in (Tag.MEASURED, Tag.REFERENCE, Tag.ASSUMED)
    ]
    return items, share_payload


def parameter_quantile(resolved: ResolvedCase, key: str, q: float) -> float:
    return float(quantile(resolved.parameters[key], q))
