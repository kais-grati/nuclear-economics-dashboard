"""Distribution summaries and histogram payloads for the API."""

from __future__ import annotations

import math

import numpy as np


def _clean(values: np.ndarray) -> np.ndarray:
    arr = np.asarray(values, dtype=float)
    return arr[np.isfinite(arr)]


def percentile(values: np.ndarray, q: float) -> float | None:
    arr = _clean(values)
    if arr.size == 0:
        return None
    return float(np.percentile(arr, q))


def summary(values: np.ndarray, unit: str, mean: bool = True) -> dict[str, object]:
    arr = _clean(values)
    if arr.size == 0:
        return {
            "median": None,
            "mean": None,
            "p10": None,
            "p50": None,
            "p90": None,
            "unit": unit,
        }
    p10, p50, p90 = np.percentile(arr, [10, 50, 90]).tolist()
    return {
        "median": p50,
        "mean": float(arr.mean()) if mean else None,
        "p10": p10,
        "p50": p50,
        "p90": p90,
        "unit": unit,
    }


def irr_summary(values: np.ndarray) -> dict[str, object]:
    arr = np.asarray(values, dtype=float)
    undefined = int(np.sum(~np.isfinite(arr)))
    payload = summary(arr, "fraction")
    payload["undefined_share"] = undefined / arr.size if arr.size else 0.0
    return payload


def histogram(
    values: np.ndarray,
    *,
    unit: str,
    bins: int = 52,
    zero_line: bool = False,
    target_line: float | None = None,
) -> dict[str, object]:
    arr = _clean(values)
    if arr.size == 0:
        raise ValueError("cannot build a distribution from no data")
    q10, q50, q90 = np.percentile(arr, [10, 50, 90]).tolist()
    span = max(float(arr.max() - arr.min()), 1e-9)
    low = float(arr.min()) - span * 0.015
    high = float(arr.max()) + span * 0.015
    edges = np.linspace(low, high, bins + 1)
    counts, edges = np.histogram(arr, bins=edges)
    cdf = np.cumsum(counts) / arr.size
    centers = 0.5 * (edges[:-1] + edges[1:])
    # Return bins as edges so the client can draw true histogram geometry.
    zero_marker = None
    if zero_line and edges[0] <= 0 <= edges[-1]:
        zero_marker = 0.0
    marker_target = None
    if target_line is not None and edges[0] <= target_line <= edges[-1]:
        marker_target = float(target_line)
    return {
        "unit": unit,
        "bins": [float(x) for x in edges],
        "counts": [int(x) for x in counts],
        "cdf": [float(x) for x in cdf],
        "centers": [float(x) for x in centers],
        "markers": {"p10": float(q10), "p50": float(q50), "p90": float(q90)},
        "zero_line": zero_marker,
        "target_line": marker_target,
    }


def probability_below(values: np.ndarray, threshold: float = 0.0) -> float:
    arr = _clean(values)
    if arr.size == 0:
        return math.nan
    return float(np.mean(arr < threshold))


def mean_or_none(values: np.ndarray) -> float | None:
    arr = _clean(values)
    return float(arr.mean()) if arr.size else None
