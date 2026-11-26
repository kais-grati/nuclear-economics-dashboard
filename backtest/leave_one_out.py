#!/usr/bin/env python3
"""Publish a leave-one-out reference-class back-test, unedited.

Each fit-eligible project is removed in turn; the lognormal cost and duration
parameters are refitted on the rest, and the removed project's actual values are
placed in the resulting predictive distribution. Results are written to
``backtest/results.json`` and are never manually adjusted.
"""

from __future__ import annotations

import json
import math
from datetime import UTC, datetime
from pathlib import Path

import numpy as np
import pandas as pd
import yaml
from scipy.stats import norm

ROOT = Path(__file__).resolve().parents[1]
PROJECTS = ROOT / "data" / "projects.csv"
PARAMETERS = ROOT / "data" / "parameters.yaml"
OUTPUT = ROOT / "backtest" / "results.json"


def _data_version() -> str:
    if not PARAMETERS.exists():
        return "unknown"
    with PARAMETERS.open("r", encoding="utf-8") as handle:
        payload = yaml.safe_load(handle)
    return str(payload.get("data_version", "unknown")) if isinstance(payload, dict) else "unknown"


def _truthy(value: object) -> bool:
    return str(value).strip().lower() in {"1", "true", "yes", "y"}


def _fit(values: np.ndarray) -> tuple[float, float]:
    logs = np.log(values)
    mu = float(np.mean(logs))
    sigma = float(np.std(logs, ddof=1)) if logs.size > 1 else float("nan")
    if values.size < 8 and math.isfinite(sigma) and sigma > 0:
        sigma = sigma * math.sqrt(8.0 / max(values.size - 1, 1))
    return mu, sigma


def _classify(row: pd.Series) -> str:
    if "reference_class" in row and isinstance(row.get("reference_class"), str):
        value = str(row["reference_class"]).strip()
        if value:
            return value
    reactor = str(row.get("reactor_type", "")).upper()
    try:
        capacity = float(row.get("net_MWe", 0))
    except (TypeError, ValueError):
        capacity = 0.0
    if capacity and capacity < 500:
        return "smr"
    if "PHWR" in reactor or "CANDU" in reactor:
        return "other"
    return "large_lwr"


def _load_projects() -> pd.DataFrame:
    if not PROJECTS.exists():
        raise FileNotFoundError(f"missing {PROJECTS}")
    frame = pd.read_csv(PROJECTS, dtype={"source_date": str})
    required = {
        "project_id",
        "name",
        "country",
        "reactor_type",
        "net_MWe",
        "quality_flag",
        "normalized_cost_2026EUR_per_kW",
        "actual_duration_years",
    }
    missing = required - set(frame.columns)
    if missing:
        raise ValueError(f"projects.csv missing columns: {sorted(missing)}")
    frame["normalized_cost_2026EUR_per_kW"] = pd.to_numeric(
        frame["normalized_cost_2026EUR_per_kW"], errors="coerce"
    )
    frame["actual_duration_years"] = pd.to_numeric(
        frame["actual_duration_years"], errors="coerce"
    )
    if "fit_eligible" in frame.columns:
        frame["_eligible"] = frame["fit_eligible"].map(_truthy)
    else:
        frame["_eligible"] = frame["quality_flag"].astype(str).str.upper().isin({"A", "B"})
    basis = frame.get("cost_basis", pd.Series("overnight", index=frame.index)).astype(str).str.lower()
    frame["_eligible"] = (
        frame["_eligible"]
        & basis.ne("total_with_idc")
        & frame["normalized_cost_2026EUR_per_kW"].notna()
        & (frame["normalized_cost_2026EUR_per_kW"] > 0)
        & frame["actual_duration_years"].notna()
        & (frame["actual_duration_years"] > 0)
    )
    frame["_class"] = frame.apply(_classify, axis=1)
    return frame


def build_backtest() -> dict[str, object]:
    frame = _load_projects()
    eligible = frame[frame["_eligible"]].copy()
    if eligible.empty:
        raise ValueError("no fit-eligible projects; back-test cannot be published")

    class_summaries: list[dict[str, object]] = []
    for class_key, group in eligible.groupby("_class"):
        cost_mu, cost_sigma = _fit(group["normalized_cost_2026EUR_per_kW"].to_numpy(float))
        duration_mu, duration_sigma = _fit(group["actual_duration_years"].to_numpy(float))
        labels = {
            "large_lwr": {"en": "Large light-water reactors", "it": "Reattori ad acqua leggera di grande taglia"},
            "smr": {"en": "Small modular reactors", "it": "Reattori modulari di piccola taglia"},
            "other": {"en": "Other reactor classes", "it": "Altre classi di reattori"},
        }
        class_summaries.append(
            {
                "key": class_key,
                "label": labels.get(class_key, {"en": class_key, "it": class_key}),
                "n_projects": int(len(group)),
                "cost_median_eur_kw": float(math.exp(cost_mu)),
                "cost_sigma_log": cost_sigma,
                "duration_median_years": float(math.exp(duration_mu)),
                "duration_sigma_log": duration_sigma,
                "small_sample": bool(len(group) < 8),
            }
        )

    projects: list[dict[str, object]] = []
    inside = 0
    total = 0
    for _, row in eligible.iterrows():
        peers = eligible[eligible["_class"] == row["_class"]].drop(index=row.name)
        if len(peers) < 3:
            continue
        cost_mu, cost_sigma = _fit(peers["normalized_cost_2026EUR_per_kW"].to_numpy(float))
        duration_mu, duration_sigma = _fit(peers["actual_duration_years"].to_numpy(float))
        actual_cost = float(row["normalized_cost_2026EUR_per_kW"])
        actual_duration = float(row["actual_duration_years"])
        if not math.isfinite(cost_sigma) or cost_sigma <= 0:
            continue
        if not math.isfinite(duration_sigma) or duration_sigma <= 0:
            continue
        cost_percentile = float(norm.cdf((math.log(actual_cost) - cost_mu) / cost_sigma))
        duration_percentile = float(
            norm.cdf((math.log(actual_duration) - duration_mu) / duration_sigma)
        )
        inside += int(0.1 <= cost_percentile <= 0.9)
        inside += int(0.1 <= duration_percentile <= 0.9)
        total += 2
        projects.append(
            {
                "project_id": str(row["project_id"]),
                "name": str(row["name"]),
                "country": str(row["country"]),
                "reactor_type": str(row["reactor_type"]),
                "quality_flag": str(row["quality_flag"]),
                "actual_cost_eur_kw": actual_cost,
                "predicted_cost_p50": float(math.exp(cost_mu)),
                "cost_percentile": cost_percentile,
                "actual_duration_years": actual_duration,
                "predicted_duration_p50": float(math.exp(duration_mu)),
                "duration_percentile": duration_percentile,
                "in_tail": bool(cost_percentile > 0.9 or duration_percentile > 0.9),
            }
        )

    projects.sort(key=lambda item: (-float(item["cost_percentile"]), str(item["name"])))

    def percentile_for(name_fragment: str, field: str) -> float | None:
        for project in projects:
            if name_fragment.lower() in str(project["name"]).lower():
                return float(project[field])
        return None

    named_tail = {
        name: percentile_for(name, "cost_percentile")
        for name in ("Vogtle", "Flamanville", "Olkiluoto")
    }
    barakah = percentile_for("Barakah", "cost_percentile")
    tail_met = all(
        value is not None and value >= 0.8 for value in named_tail.values()
    ) and (barakah is None or barakah <= 0.8)
    share = inside / total if total else 0.0

    return {
        "generated_at": datetime.now(UTC).isoformat(),
        "data_version": _data_version(),
        "methodology": {
            "en": (
                "Leave-one-out lognormal fit by reference class. Each project is scored "
                "against parameters refitted without it. Class C, total-with-IDC and "
                "under-construction observations are excluded from the fits but remain "
                "visible elsewhere in the data."
            ),
            "it": (
                "Stima lognormale leave-one-out per classe di riferimento. Ogni progetto "
                "è valutato rispetto a parametri rifittati senza di esso. Le osservazioni "
                "di classe C, quelle total-with-IDC e i progetti in costruzione sono "
                "esclusi dalle stime."
            ),
        },
        "class_summary": class_summaries,
        "projects": projects,
        "targets": {
            "share_inside_p10_p90": share,
            "target": 0.8,
            "tail_expectations_met": bool(tail_met),
            "narrative": {
                "en": (
                    f"{share:.0%} of scored actuals fall between P10 and P90 across cost and "
                    "duration. The target is about 80%. Named upper-tail expectations: "
                    + (
                        "met."
                        if tail_met
                        else "not fully met — publish this result as-is."
                    )
                ),
                "it": (
                    f"{share:.0%} dei valori osservati rientra tra P10 e P90 su costo e "
                    "durata. L'obiettivo è circa l'80%. Aspettative di coda superiore: "
                    + (
                        "soddisfatte."
                        if tail_met
                        else "non pienamente soddisfatte — pubblicare il risultato così com'è."
                    )
                ),
            },
        },
    }


def main() -> None:
    payload = build_backtest()
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT.open("w", encoding="utf-8") as handle:
        json.dump(payload, handle, indent=2, ensure_ascii=False)
        handle.write("\n")
    print(f"Wrote {OUTPUT} with {len(payload['projects'])} projects")


if __name__ == "__main__":
    main()
