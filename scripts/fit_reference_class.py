#!/usr/bin/env python3
"""Fit log-normal reference-class distributions to normalised project data.

The fit is deliberately simple and reproducible:

* cost observations are ``normalized_cost_2026EUR_per_kW`` (constant 2026 EUR,
  overnight-equivalent; see ``normalise_projects.py`` for the normalisation);
* duration observations are ``actual_duration_years``;
* only rows with ``fit_eligible == "True"`` (cost) or
  ``duration_fit_eligible == "True"`` (duration) enter the fit;
* quality C rows are never fit-eligible by construction (validated here);
* the fitted log-normal parameters are the mean and sample standard deviation
  (ddof=1) of the natural logarithms, so ``median = exp(mu)``.

Small samples are reported, never hidden: ``small_sample`` is true when n < 8,
and leave-one-out ranges show how much a single project moves the median.

Usage:
    python scripts/fit_reference_class.py
    python scripts/fit_reference_class.py --projects data/projects.csv --out data/fits.json
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import statistics
from pathlib import Path
from typing import Any

DATA_VERSION = "2026.11.1"
RELEASE_DATE = "2026-11-26"
PRICE_YEAR = 2026
MIN_FIT_SAMPLE = 8

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PROJECTS = ROOT / "data" / "projects.csv"
DEFAULT_FITS = ROOT / "data" / "fits.json"

# Reference class definition. The dashboard has one completed large-LWR class;
# SMR classes have no completed reference units and are therefore not fitted.
LARGE_LWR_IDS = {
    "vogtle-3-4",
    "flamanville-3",
    "olkiluoto-3",
    "barakah-1-4",
    "watts-bar-2",
    "mochovce-3-4",
    "shin-kori-3-4",
    "shin-hanul-1-2",
    "kudankulam-1-2",
    "watts-bar-1",
}


def _truthy(value: str | None) -> bool:
    return str(value).strip().lower() in {"1", "true", "yes", "y"}


def _float(value: str | None, default: float | None = None) -> float | None:
    if value is None or str(value).strip() == "":
        return default
    return float(value)


def lognormal_fit(values: list[float]) -> dict[str, Any]:
    """Fit a log-normal distribution to positive values.

    Returns median, sigma_log (sample SD of logs, ddof=1), mean of logs and
    central 80% interval. n < 2 returns sigma_log 0 and flags insufficient data.
    """
    clean = [float(v) for v in values if v is not None and float(v) > 0]
    n = len(clean)
    if n == 0:
        return {
            "n": 0,
            "median": None,
            "sigma_log": None,
            "mu_log": None,
            "p10": None,
            "p90": None,
            "small_sample": True,
            "insufficient_data": True,
        }
    logs = [math.log(v) for v in clean]
    mu = statistics.fmean(logs)
    sigma = statistics.stdev(logs) if n > 1 else 0.0
    p10 = math.exp(mu + sigma * statistics.NormalDist().inv_cdf(0.10))
    p90 = math.exp(mu + sigma * statistics.NormalDist().inv_cdf(0.90))
    return {
        "n": n,
        "median": round(math.exp(mu), 3),
        "sigma_log": round(sigma, 6),
        "mu_log": round(mu, 6),
        "p10": round(p10, 3),
        "p90": round(p90, 3),
        "small_sample": n < MIN_FIT_SAMPLE,
        "insufficient_data": n < 2,
    }


def leave_one_out(values: list[float]) -> dict[str, Any]:
    """Jackknife influence of each observation on median and sigma_log."""
    if len(values) < 3:
        return {"n": len(values), "available": False}
    full = lognormal_fit(values)
    rows: list[dict[str, Any]] = []
    for index, _value in enumerate(values):
        reduced = values[:index] + values[index + 1 :]
        fit = lognormal_fit(reduced)
        rows.append(
            {
                "dropped_index": index,
                "median": fit["median"],
                "sigma_log": fit["sigma_log"],
                "median_delta": round(fit["median"] - full["median"], 3),  # type: ignore[operator]
                "sigma_delta": round(fit["sigma_log"] - full["sigma_log"], 6),  # type: ignore[operator]
            }
        )
    medians = [r["median"] for r in rows if r["median"] is not None]
    sigmas = [r["sigma_log"] for r in rows if r["sigma_log"] is not None]
    most_influential = max(rows, key=lambda r: abs(r["median_delta"]))
    return {
        "n": len(values),
        "available": True,
        "median_range": [min(medians), max(medians)],
        "sigma_range": [min(sigmas), max(sigmas)],
        "max_abs_median_delta": abs(most_influential["median_delta"]),
        "most_influential_index": most_influential["dropped_index"],
        "rows": rows,
    }


def fit_reference_classes(rows: list[dict[str, str]]) -> dict[str, Any]:
    """Fit the large-LWR reference class and report exclusions and subgroups."""
    selected = [r for r in rows if r["project_id"] in LARGE_LWR_IDS]
    if not selected:
        raise ValueError("no large-LWR reference rows found")

    cost_rows = [
        r
        for r in selected
        if _truthy(r.get("fit_eligible")) and r.get("quality_flag") in {"A", "B"}
    ]
    duration_rows = [
        r
        for r in selected
        if _truthy(r.get("duration_fit_eligible")) and r.get("quality_flag") in {"A", "B"}
    ]

    cost_values = [float(r["normalized_cost_2026EUR_per_kW"]) for r in cost_rows]
    duration_values = [float(r["actual_duration_years"]) for r in duration_rows]

    cost_fit = lognormal_fit(cost_values)
    duration_fit = lognormal_fit(duration_values)

    subgroups: dict[str, Any] = {}
    for key in ("western_oecd", "export_build"):
        sub_costs = [
            float(r["normalized_cost_2026EUR_per_kW"])
            for r in cost_rows
            if r.get("reference_subgroup") == key
        ]
        sub_durations = [
            float(r["actual_duration_years"])
            for r in duration_rows
            if r.get("reference_subgroup") == key
        ]
        subgroups[key] = {
            "n_cost": len(sub_costs),
            "cost": lognormal_fit(sub_costs),
            "n_duration": len(sub_durations),
            "duration": lognormal_fit(sub_durations),
            "note": "Subgroup medians are descriptive only; the preset uses the pooled fit.",
        }

    excluded = [r["project_id"] for r in selected if r not in cost_rows]
    warnings: list[str] = []
    if cost_fit["small_sample"]:
        warnings.append(
            f"Cost reference class has n={cost_fit['n']} < {MIN_FIT_SAMPLE}; treat the median as indicative."
        )
    if duration_fit["small_sample"]:
        warnings.append(
            f"Duration reference class has n={duration_fit['n']} < {MIN_FIT_SAMPLE}; treat the median as indicative."
        )
    warnings.append(
        "The pooled class mixes European/US first-of-a-kind builds, Korean export builds and an Indian state build. "
        "It measures the observed global reference class, not an Italian-specific cost. The western_oecd subgroup median is reported separately."
    )
    warnings.append(
        "Costs quoted including interest during construction were converted to an overnight-equivalent with a modelled 5% real linear-spend IDC factor; "
        "rows are flagged by idc_treatment. This introduces an analyst assumption of roughly +/-10-15% on affected rows."
    )
    warnings.append(
        "Quality C rows are displayed in projects.csv but excluded from all fits. Under-construction projects are excluded."
    )

    return {
        "data_version": DATA_VERSION,
        "released": RELEASE_DATE,
        "price_year": PRICE_YEAR,
        "currency": "EUR",
        "generated_by": "scripts/fit_reference_class.py",
        "method": {
            "distribution": "lognormal",
            "cost_metric": "normalized_cost_2026EUR_per_kW",
            "duration_metric": "actual_duration_years (construction start to project completion milestone)",
            "estimator": "mean and sample standard deviation (ddof=1) of natural logarithms",
            "median": "exp(mean(log x))",
            "central_interval": "p10/p90 from lognormal quantiles",
            "fit_rule": "fit_eligible=True and quality_flag in {A,B}; duration uses duration_fit_eligible",
            "small_sample_threshold": MIN_FIT_SAMPLE,
            "idc_treatment": "reported IDC subtracted where disclosed; otherwise 1 + 0.05*min(T,20)/2 modelled factor for total-including-IDC costs",
        },
        "reference_classes": [
            {
                "key": "large_lwr_completed",
                "name": {"en": "Completed large LWR projects", "it": "Progetti LWR di grande taglia completati"},
                "sample_size": cost_fit["n"],
                "duration_sample_size": duration_fit["n"],
                "source": "Own reference-class fit of data/projects.csv; project facts from IAEA PRIS/WNA and national audits",
                "source_date": RELEASE_DATE,
                "url": "https://pris.iaea.org/PRIS/home.aspx",
                "notes": "Pooled completed large LWR projects with A/B quality cost data. Under-construction and quality C rows excluded.",
                "cost": cost_fit,
                "duration": duration_fit,
                "leave_one_out": {
                    "cost": leave_one_out(cost_values),
                    "duration": leave_one_out(duration_values),
                },
                "subgroups": subgroups,
                "sample_ids_cost": [r["project_id"] for r in cost_rows],
                "sample_ids_duration": [r["project_id"] for r in duration_rows],
                "excluded_ids": excluded,
            }
        ],
        "warnings": warnings,
    }


def write_fits(fits: dict[str, Any], path: Path = DEFAULT_FITS) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as handle:
        json.dump(fits, handle, indent=2, ensure_ascii=False)
        handle.write("\n")


def load_rows(path: Path = DEFAULT_PROJECTS) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--projects", type=Path, default=DEFAULT_PROJECTS)
    parser.add_argument("--out", type=Path, default=DEFAULT_FITS)
    parser.add_argument("--quiet", action="store_true")
    args = parser.parse_args()

    rows = load_rows(args.projects)
    missing = [r["project_id"] for r in rows if not r.get("normalized_cost_2026EUR_per_kW")]
    if missing:
        raise SystemExit(
            "normalised costs missing for: " + ", ".join(missing) + ". Run scripts/normalise_projects.py --write first."
        )
    fits = fit_reference_classes(rows)
    write_fits(fits, args.out)
    if not args.quiet:
        rc = fits["reference_classes"][0]
        print(
            f"wrote {args.out}: cost n={rc['cost']['n']} median={rc['cost']['median']} EUR_2026/kW "
            f"sigma_log={rc['cost']['sigma_log']}; duration n={rc['duration']['n']} "
            f"median={rc['duration']['median']} y sigma_log={rc['duration']['sigma_log']}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
