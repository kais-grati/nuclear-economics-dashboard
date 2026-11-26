"""Deterministic NPV/LCOE response surfaces and zero-NPV contours."""

from __future__ import annotations

import numpy as np

from engine.cashflow import evaluate_batch, inputs_from_samples
from engine.labels import INPUT_LABELS
from engine.resolve import ResolvedCase
from engine.sampling import deterministic_inputs

GRID_POINTS = 15


def _grid(center: float, half_width: float, low: float, high: float) -> np.ndarray:
    lo = max(low, center - half_width)
    hi = min(high, center + half_width)
    values = np.linspace(lo, hi, GRID_POINTS)
    values = np.unique(np.append(values, center))
    return values


def _constant_samples(resolved: ResolvedCase, n: int) -> dict[str, np.ndarray]:
    base = deterministic_inputs(resolved)
    return {key: np.full(n, value[0], dtype=float) for key, value in base.items()}


def _grid_metrics(
    resolved: ResolvedCase,
    x_values: np.ndarray,
    y_values: np.ndarray,
    vary: str,
) -> tuple[np.ndarray, np.ndarray]:
    """Evaluate an outer-grid of x (columns) and y (rows)."""
    xx, yy = np.meshgrid(x_values, y_values)
    n = xx.size
    samples = _constant_samples(resolved, n)
    if vary == "build_time":
        samples["build_time_years"] = yy.ravel()
        discount = np.repeat(xx[0, :], len(y_values))
    elif vary == "overnight_cost":
        samples["overnight_cost_eur_kw"] = xx.ravel()
        discount = np.repeat(yy[:, 0], len(x_values))
    else:  # pragma: no cover
        raise ValueError(f"unsupported heatmap driver {vary}")
    # np.meshgrid/ravel order is row-major: x varies fastest.
    inputs = inputs_from_samples(
        resolved,
        samples,
        discount_rate=discount,
        compute_irr=False,
    )
    result = evaluate_batch(inputs)
    npv = (result.npv_eur / 1e6).reshape(len(y_values), len(x_values))
    lcoe = result.lcoe_eur_mwh.reshape(len(y_values), len(x_values))
    return npv, lcoe


def _marching_squares(
    x: np.ndarray, y: np.ndarray, z: np.ndarray, level: float
) -> list[list[list[float]]]:
    """Return zero-level contour segments as two-point SVG-style paths."""
    paths: list[list[list[float]]] = []
    for row in range(len(y) - 1):
        for col in range(len(x) - 1):
            corners = [
                (float(x[col]), float(y[row]), float(z[row, col])),
                (float(x[col + 1]), float(y[row]), float(z[row, col + 1])),
                (float(x[col + 1]), float(y[row + 1]), float(z[row + 1, col + 1])),
                (float(x[col]), float(y[row + 1]), float(z[row + 1, col])),
            ]
            crossings: list[list[float]] = []
            edges = ((0, 1), (1, 2), (2, 3), (3, 0))
            for a, b in edges:
                xa, ya, za = corners[a]
                xb, yb, zb = corners[b]
                if (za - level) * (zb - level) < 0:
                    t = (level - za) / (zb - za)
                    crossings.append([xa + t * (xb - xa), ya + t * (yb - ya)])
                elif abs(za - level) < 1e-12:
                    crossings.append([xa, ya])
            unique: list[list[float]] = []
            for point in crossings:
                if not any(abs(point[0] - q[0]) < 1e-12 and abs(point[1] - q[1]) < 1e-12 for q in unique):
                    unique.append(point)
            if len(unique) == 2:
                paths.append(unique)
            elif len(unique) == 4:
                # Ambiguous saddle: join the first two; a second segment is drawn by
                # the neighbouring cell.
                paths.append(unique[:2])
                paths.append(unique[2:])
    return paths


def _label(en: str, it: str) -> dict[str, str]:
    return {"en": en, "it": it}


def calculate_heatmaps(resolved: ResolvedCase) -> dict[str, dict[str, object]]:
    values = resolved.values
    wacc = resolved.discount_rate
    build = values["build_time_years"]
    cost = values["overnight_cost_eur_kw"]

    wacc_values = _grid(wacc, max(0.02, wacc * 0.55), 0.005, 0.20)
    build_values = _grid(build, max(2.0, build * 0.45), 1.0, 30.0)
    cost_values = _grid(cost, max(1500.0, cost * 0.40), 1000.0, 25000.0)

    npv_wb, lcoe_wb = _grid_metrics(resolved, wacc_values, build_values, "build_time")
    npv_cw, lcoe_cw = _grid_metrics(resolved, cost_values, wacc_values, "overnight_cost")

    def labels(key: str) -> dict[str, str]:
        return INPUT_LABELS[key].model_dump()

    def payload(
        key: str,
        title_en: str,
        title_it: str,
        x_key: str,
        y_key: str,
        x: np.ndarray,
        y: np.ndarray,
        z: np.ndarray,
        z_unit: str,
        current_x: float,
        current_y: float,
        diverging: bool,
        contour: bool = False,
    ) -> dict[str, object]:
        contours = []
        if contour:
            level = 0.0
            if float(z.min()) <= level <= float(z.max()):
                contours = [{"level": 0.0, "paths": _marching_squares(x, y, z, level)}]
        return {
            "key": key,
            "title": _label(title_en, title_it),
            "x_key": x_key,
            "y_key": y_key,
            "x_label": labels(x_key),
            "y_label": labels(y_key),
            "x_unit": "fraction" if x_key in {"discount_rate"} else "EUR_2026/kW",
            "y_unit": "fraction" if y_key in {"discount_rate"} else "years",
            "z_unit": z_unit,
            "x": [float(v) for v in x],
            "y": [float(v) for v in y],
            "z": [[float(v) for v in row] for row in z],
            "contours": contours,
            "current": {"x": float(current_x), "y": float(current_y)},
            "diverging": diverging,
        }

    return {
        "npv_wacc_build": payload(
            "npv_wacc_build",
            "NPV across WACC and construction time",
            "VAN al variare di WACC e durata di costruzione",
            "discount_rate",
            "build_time_years",
            wacc_values,
            build_values,
            npv_wb,
            "EUR_2026_million",
            wacc,
            build,
            True,
            contour=True,
        ),
        "lcoe_wacc_build": payload(
            "lcoe_wacc_build",
            "LCOE across WACC and construction time",
            "LCOE al variare di WACC e durata di costruzione",
            "discount_rate",
            "build_time_years",
            wacc_values,
            build_values,
            lcoe_wb,
            "EUR_2026/MWh",
            wacc,
            build,
            False,
        ),
        "npv_cost_wacc": payload(
            "npv_cost_wacc",
            "NPV across overnight cost and WACC",
            "VAN al variare del costo overnight e del WACC",
            "overnight_cost_eur_kw",
            "discount_rate",
            cost_values,
            wacc_values,
            npv_cw,
            "EUR_2026_million",
            cost,
            wacc,
            True,
            contour=True,
        ),
        "lcoe_cost_wacc": payload(
            "lcoe_cost_wacc",
            "LCOE across overnight cost and WACC",
            "LCOE al variare del costo overnight e del WACC",
            "overnight_cost_eur_kw",
            "discount_rate",
            cost_values,
            wacc_values,
            lcoe_cw,
            "EUR_2026/MWh",
            cost,
            wacc,
            False,
        ),
        # A target-price contour is intentionally not drawn on LCOE maps; the target
        # is shown as a threshold in the UI and the NPV=0 contour is the decision line.
    }
