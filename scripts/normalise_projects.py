#!/usr/bin/env python3
"""Normalise reference-class project costs and durations, then regenerate fits.

Normalisation is deterministic and uses only committed reference tables:

1. **Unit cost**: ``actual_cost`` is in billions of local currency and is divided
   by net capacity to obtain local currency per kW.
2. **FX**: local currency is converted to EUR at the ECB annual average reference
   rate for the cost year (``data/reference/fx_annual.csv``). EUR rows use 1.0.
   Pre-1999 USD uses the 1999 ECB rate as a synthetic-euro proxy (flagged).
3. **Inflation**: EUR values are deflated/inflated to constant 2026 EUR with the
   euro-area HICP (EA19, all items, 2015=100) annual average. 2026 uses the ECB
   September 2026 staff projection of 3.0% on the 2025 actual.
4. **IDC**: costs quoted including interest during construction are converted to
   an overnight-equivalent. Where reported IDC is available (Kudankulam) it is
   subtracted directly. Otherwise the script divides by
   ``1 + 0.05 * min(T, 20) / 2``, the approximate interest factor for a linear
   spend profile at a 5% real discount rate over T years. This is an explicit
   analyst assumption, tagged in the project notes and documented in
   ``docs/data-workpackage.md``.
5. **Overrun ratios**: actual / announced, only when both values exist and are in
   the same currency. Missing announced values are left blank rather than
   imputed.

Duration is measured from ``construction_start`` to ``duration_end_date`` (the
project completion milestone, usually first-unit commercial operation or, for
multi-unit projects, the last unit's completion). Suspended-then-resumed projects
use the effective restart date and say so in ``notes``.

Usage:
    python scripts/normalise_projects.py --write
    python scripts/normalise_projects.py --check
"""

from __future__ import annotations

import argparse
import csv
import sys
from datetime import date
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from fit_reference_class import (  # noqa: E402
    DATA_VERSION,
    DEFAULT_FITS,
    DEFAULT_PROJECTS,
    RELEASE_DATE,
    fit_reference_classes,
    write_fits,
)

ROOT = SCRIPT_DIR.parent
DEFAULT_HICP = ROOT / "data" / "reference" / "hicp_ea_2015_100.csv"
DEFAULT_FX = ROOT / "data" / "reference" / "fx_annual.csv"

PRICE_YEAR = 2026
IDC_RATE_REAL = 0.05
IDC_MAX_YEARS = 20.0

COMPUTED_COLUMNS = (
    "normalized_cost_2026EUR_per_kW",
    "normalized_cost_2026EUR_per_kW_pre_idc",
    "idc_factor",
    "fx_local_per_eur",
    "hicp_index_used",
    "actual_duration_years",
    "cost_overrun_ratio",
    "duration_overrun_ratio",
)


def load_hicp(path: Path = DEFAULT_HICP) -> dict[int, float]:
    with path.open(newline="", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))
    index = {int(r["year"]): float(r["index_2015_100"]) for r in rows}
    if PRICE_YEAR not in index:
        raise ValueError(f"HICP table {path} has no {PRICE_YEAR} value")
    return index


def load_fx(path: Path = DEFAULT_FX) -> dict[tuple[int, str], float]:
    with path.open(newline="", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))
    return {(int(r["year"]), r["currency"]): float(r["local_per_eur"]) for r in rows}


def _value(row: dict[str, str], key: str) -> str:
    return str(row.get(key, "")).strip()


def _optional_float(row: dict[str, str], key: str) -> float | None:
    raw = _value(row, key)
    return float(raw) if raw else None


def duration_years(row: dict[str, str]) -> float | None:
    end = _value(row, "duration_end_date")
    start = _value(row, "construction_start")
    if not end or not start:
        return None
    if _value(row, "status") == "under_construction":
        return None
    return (date.fromisoformat(end) - date.fromisoformat(start)).days / 365.25


def normalise_row(
    row: dict[str, str], hicp: dict[int, float], fx: dict[tuple[int, str], float]
) -> dict[str, Any]:
    actual = float(_value(row, "actual_cost"))
    capacity = float(_value(row, "net_MWe"))
    price_year = int(_value(row, "price_year"))
    currency = _value(row, "cost_currency")
    if capacity <= 0:
        raise ValueError(f"{row['project_id']}: net_MWe must be positive")
    if currency not in {"EUR", "USD", "GBP", "KRW", "CNY", "INR", "RUB"}:
        raise ValueError(f"{row['project_id']}: unsupported currency {currency}")
    if currency == "EUR":
        rate = 1.0
    else:
        try:
            rate = fx[(price_year, currency)]
        except KeyError as exc:
            raise ValueError(
                f"{row['project_id']}: no ECB FX rate for {currency} in {price_year}"
            ) from exc
    if price_year not in hicp:
        raise ValueError(f"{row['project_id']}: no HICP index for {price_year}")

    local_per_kw = actual * 1_000_000.0 / capacity  # bn local / MW = 1e6 local/kW
    eur_2026_pre_idc = local_per_kw / rate * hicp[PRICE_YEAR] / hicp[price_year]

    basis = _value(row, "cost_basis")
    treatment = _value(row, "idc_treatment")
    reported_idc = _optional_float(row, "reported_idc_local_bn")
    idc_factor = 1.0
    eur_2026 = eur_2026_pre_idc

    includes_idc = basis in {"total_incl_idc", "total_incl_idc_and_fuel"}
    if includes_idc:
        if treatment == "reported" and reported_idc is not None:
            overnight_local = (actual - reported_idc) * 1_000_000.0 / capacity
            eur_2026 = overnight_local / rate * hicp[PRICE_YEAR] / hicp[price_year]
            idc_factor = eur_2026_pre_idc / eur_2026
        else:
            idc_years = _optional_float(row, "idc_duration_years")
            if idc_years is None:
                idc_years = duration_years(row) or float(_value(row, "announced_duration_years"))
            idc_factor = 1.0 + IDC_RATE_REAL * min(idc_years, IDC_MAX_YEARS) / 2.0
            eur_2026 = eur_2026_pre_idc / idc_factor

    announced = _optional_float(row, "announced_cost")
    cost_overrun = None
    if announced is not None and announced > 0:
        cost_overrun = actual / announced

    actual_duration = duration_years(row)
    announced_duration = _optional_float(row, "announced_duration_years")
    duration_overrun = None
    if actual_duration is not None and announced_duration:
        duration_overrun = actual_duration / announced_duration

    return {
        "normalized_cost_2026EUR_per_kW": round(eur_2026, 1),
        "normalized_cost_2026EUR_per_kW_pre_idc": round(eur_2026_pre_idc, 1),
        "idc_factor": round(idc_factor, 4),
        "fx_local_per_eur": round(rate, 6),
        "hicp_index_used": round(hicp[price_year], 4),
        "actual_duration_years": round(actual_duration, 3) if actual_duration is not None else "",
        "cost_overrun_ratio": round(cost_overrun, 3) if cost_overrun is not None else "",
        "duration_overrun_ratio": round(duration_overrun, 3) if duration_overrun is not None else "",
    }


def validate_rows(rows: list[dict[str, str]]) -> list[str]:
    problems: list[str] = []
    if len(rows) < 15:
        problems.append(f"only {len(rows)} project rows; requirement is >=15")
    required = {
        "project_id",
        "name",
        "country",
        "reactor_type",
        "vendor",
        "net_MWe",
        "construction_start",
        "actual_cost",
        "cost_currency",
        "cost_basis",
        "price_year",
        "source_url",
        "source_date",
        "quality_flag",
        "notes",
    }
    seen: set[str] = set()
    fit_eligible = 0
    completed = 0
    for row in rows:
        pid = _value(row, "project_id")
        missing = sorted(key for key in required if not _value(row, key))
        if missing:
            problems.append(f"{pid}: missing required fields {missing}")
        if pid in seen:
            problems.append(f"{pid}: duplicate project_id")
        seen.add(pid)
        if not _value(row, "source_url").startswith("http"):
            problems.append(f"{pid}: source_url is not an http(s) URL")
        if _value(row, "quality_flag") not in {"A", "B", "C"}:
            problems.append(f"{pid}: quality_flag must be A/B/C")
        if _value(row, "quality_flag") == "C" and _value(row, "fit_eligible").lower() == "true":
            problems.append(f"{pid}: quality C row must not be fit-eligible")
        if _value(row, "fit_eligible").lower() == "true":
            fit_eligible += 1
        if _value(row, "status") in {"completed", "commissioning"}:
            completed += 1
    if fit_eligible < 8:
        problems.append(f"only {fit_eligible} fit-eligible A/B observations; requirement is >=8")
    if completed < 15:
        problems.append(f"only {completed} completed/commissioning rows; requirement is >=15")
    return problems


def write_projects(
    rows: list[dict[str, str]],
    columns: list[str],
    hicp: dict[int, float],
    fx: dict[tuple[int, str], float],
    path: Path,
) -> None:
    for row in rows:
        row.update(normalise_row(row, hicp, fx))
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=columns)
        writer.writeheader()
        writer.writerows(rows)


def check_projects(
    rows: list[dict[str, str]],
    hicp: dict[int, float],
    fx: dict[tuple[int, str], float],
    tolerance: float = 0.11,
) -> list[str]:
    mismatches: list[str] = []
    for row in rows:
        expected = normalise_row(row, hicp, fx)
        for key, value in expected.items():
            current = _value(row, key)
            if value == "":
                if current:
                    mismatches.append(f"{row['project_id']}: {key} should be blank, found {current}")
                continue
            try:
                if abs(float(current) - float(value)) > tolerance:
                    mismatches.append(
                        f"{row['project_id']}: {key} expected {value}, found {current or 'blank'}"
                    )
            except ValueError:
                mismatches.append(f"{row['project_id']}: {key} not numeric ({current!r})")
    return mismatches


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--projects", type=Path, default=DEFAULT_PROJECTS)
    parser.add_argument("--hicp", type=Path, default=DEFAULT_HICP)
    parser.add_argument("--fx", type=Path, default=DEFAULT_FX)
    parser.add_argument("--fits", type=Path, default=DEFAULT_FITS)
    parser.add_argument("--write", action="store_true", help="rewrite projects.csv with computed fields")
    parser.add_argument("--check", action="store_true", help="verify computed fields without writing")
    parser.add_argument("--no-fits", action="store_true", help="do not regenerate data/fits.json")
    args = parser.parse_args()

    if not args.write and not args.check:
        parser.error("choose --write or --check")

    with args.projects.open(newline="", encoding="utf-8") as handle:
        reader = csv.DictReader(handle)
        rows = list(reader)
        columns = list(reader.fieldnames or [])

    for column in COMPUTED_COLUMNS:
        if column not in columns:
            columns.append(column)

    problems = validate_rows(rows)
    hicp = load_hicp(args.hicp)
    fx = load_fx(args.fx)

    if args.write:
        write_projects(rows, columns, hicp, fx, args.projects)
        print(f"wrote {args.projects} ({len(rows)} rows, {DATA_VERSION}, released {RELEASE_DATE})")
    else:
        mismatches = check_projects(rows, hicp, fx)
        if mismatches:
            print("normalisation check failed:")
            for item in mismatches:
                print("  -", item)
            return 1
        print(f"normalisation check passed for {len(rows)} rows")

    if problems:
        print("dataset warnings/errors:")
        for item in problems:
            print("  -", item)

    if not args.no_fits:
        # Reload after a write so the fit sees the computed values.
        with args.projects.open(newline="", encoding="utf-8") as handle:
            fit_rows = list(csv.DictReader(handle))
        fits = fit_reference_classes(fit_rows)
        write_fits(fits, args.fits)
        rc = fits["reference_classes"][0]
        print(
            f"wrote {args.fits}: cost n={rc['cost']['n']} median={rc['cost']['median']} "
            f"EUR_2026/kW sigma_log={rc['cost']['sigma_log']}; duration n={rc['duration']['n']} "
            f"median={rc['duration']['median']} y sigma_log={rc['duration']['sigma_log']}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
