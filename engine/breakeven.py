"""Break-even drivers. The overnight-cost break-even is exact, not numerical."""

from __future__ import annotations

from collections.abc import Callable

import numpy as np
from scipy.optimize import brentq

from engine.cashflow import evaluate_deterministic
from engine.distributions import cdf
from engine.labels import INPUT_LABELS
from engine.resolve import ResolvedCase


def _note(en: str, it: str) -> dict[str, str]:
    return {"en": en, "it": it}


def _not_solvable(
    key: str,
    value_unit: str,
    note_en: str,
    note_it: str,
    *,
    percentile: float | None = None,
) -> dict[str, object]:
    return {
        "driver": key,
        "label": INPUT_LABELS[key].model_dump(),
        "value": None,
        "unit": value_unit,
        "percentile": percentile,
        "status": "not_solvable",
        "note": _note(note_en, note_it),
    }


def _solve_brent(
    function: Callable[[float], float],
    low: float,
    high: float,
) -> float | None:
    try:
        f_low = function(low)
        f_high = function(high)
    except (FloatingPointError, ZeroDivisionError):
        return None
    if not np.isfinite(f_low) or not np.isfinite(f_high) or f_low * f_high > 0:
        return None
    try:
        return float(brentq(function, low, high, xtol=1e-5, rtol=1e-8, maxiter=100))
    except (ValueError, RuntimeError):
        return None


def calculate_breakevens(resolved: ResolvedCase) -> list[dict[str, object]]:
    target = resolved.target_price_eur_mwh
    base = evaluate_deterministic(resolved, compute_irr=False)

    # 1. Overnight cost: exact through LCOE = a + b * C_ovn.
    cost_param = resolved.parameters["overnight_cost_eur_kw"]
    a = float(base.lcoe_a[0])
    b = float(base.lcoe_b[0])
    if np.isfinite(a) and np.isfinite(b) and b > 0:
        cost_star = (target - a) / b
        if cost_star > 0:
            cost_item = {
                "driver": "overnight_cost_eur_kw",
                "label": INPUT_LABELS["overnight_cost_eur_kw"].model_dump(),
                "value": float(cost_star),
                "unit": "EUR_2026/kW",
                "percentile": cdf(cost_param, float(cost_star)),
                "status": "solved",
                "note": _note(
                    "Exact via LCOE = a + b × overnight cost, holding build time, "
                    "discount rate and capacity factor fixed.",
                    "Esatto tramite LCOE = a + b × costo overnight, a parità di durata "
                    "di costruzione, tasso di sconto e fattore di carico.",
                ),
            }
        else:
            cost_item = _not_solvable(
                "overnight_cost_eur_kw",
                "EUR_2026/kW",
                "Even a zero overnight cost does not reach the target price under "
                "these assumptions.",
                "Anche un costo overnight nullo non raggiunge il prezzo obiettivo con "
                "queste ipotesi.",
            )
    else:
        cost_item = _not_solvable(
            "overnight_cost_eur_kw",
            "EUR_2026/kW",
            "Cost linearity is unavailable for this case.",
            "La linearità del costo non è disponibile per questo caso.",
        )

    # 2. Build time.
    build_param = resolved.parameters["build_time_years"]

    def build_gap(years: float) -> float:
        return float(
            evaluate_deterministic(
                resolved,
                overrides={"build_time_years": float(years)},
                compute_irr=False,
            ).lcoe_eur_mwh[0]
            - target
        )

    build_star = _solve_brent(build_gap, 0.4, 30.0)
    if build_star is not None:
        build_item = {
            "driver": "build_time_years",
            "label": INPUT_LABELS["build_time_years"].model_dump(),
            "value": build_star,
            "unit": "years",
            "percentile": cdf(build_param, build_star),
            "status": "solved",
            "note": _note(
                "Brent root-finding at reference-class medians for all other inputs.",
                "Ricerca della radice con Brent, con gli altri input ai valori mediani "
                "della classe di riferimento.",
            ),
        }
    else:
        build_item = _not_solvable(
            "build_time_years",
            "years",
            "No break-even construction duration exists between 0.4 and 30 years at "
            "this target price.",
            "Non esiste una durata di costruzione di break-even tra 0,4 e 30 anni a "
            "questo prezzo obiettivo.",
            percentile=None,
        )

    # 3. Discount rate.
    def wacc_gap(rate: float) -> float:
        return float(
            evaluate_deterministic(
                resolved,
                discount_rate=float(rate),
                compute_irr=False,
            ).lcoe_eur_mwh[0]
            - target
        )

    wacc_star = _solve_brent(wacc_gap, 0.0005, 0.50)
    if wacc_star is not None:
        wacc_item = {
            "driver": "discount_rate",
            "label": INPUT_LABELS["discount_rate"].model_dump(),
            "value": wacc_star,
            "unit": "fraction",
            "percentile": None,
            "status": "solved",
            "note": _note(
                "Brent solve. The financing preset is a discrete choice, so there is "
                "no reference-class percentile for WACC.",
                "Soluzione Brent. Il preset di finanziamento è una scelta discreta, "
                "quindi non esiste un percentile di classe di riferimento per il WACC.",
            ),
        }
    else:
        wacc_item = _not_solvable(
            "discount_rate",
            "fraction",
            "No break-even WACC exists between 0.05% and 50% at this target price.",
            "Non esiste un WACC di break-even tra 0,05% e 50% a questo prezzo obiettivo.",
        )

    # 4. Capacity factor.
    cf_param = resolved.parameters["capacity_factor"]

    def cf_gap(cf: float) -> float:
        return float(
            evaluate_deterministic(
                resolved,
                overrides={"capacity_factor": float(cf)},
                compute_irr=False,
            ).lcoe_eur_mwh[0]
            - target
        )

    cf_star = _solve_brent(cf_gap, 0.20, 0.985)
    if cf_star is not None:
        cf_item = {
            "driver": "capacity_factor",
            "label": INPUT_LABELS["capacity_factor"].model_dump(),
            "value": cf_star,
            "unit": "fraction",
            "percentile": cdf(cf_param, cf_star),
            "status": "solved",
            "note": _note(
                "Brent solve. LCOE falls as the steady-state capacity factor rises.",
                "Soluzione Brent. Il LCOE diminuisce al crescere del fattore di carico "
                "a regime.",
            ),
        }
    else:
        cf_item = _not_solvable(
            "capacity_factor",
            "fraction",
            "No break-even capacity factor exists between 20% and 98.5% at this target.",
            "Non esiste un fattore di carico di break-even tra il 20% e il 98,5% a "
            "questo prezzo obiettivo.",
        )

    return [cost_item, build_item, wacc_item, cf_item]
