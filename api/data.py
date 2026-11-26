"""Data loading and source registry. I/O lives here, never in the engine."""

from __future__ import annotations

import csv
import hashlib
import json
import os
import re
from dataclasses import dataclass
from datetime import date
from functools import lru_cache
from pathlib import Path
from typing import Any, cast
from urllib.parse import urlparse

import yaml

from engine.labels import INPUT_LABELS
from engine.models import DataBundle, SiteRecord, Tag

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DATA_DIR = ROOT / "data"


class DataLoadError(RuntimeError):
    pass


@dataclass(frozen=True)
class SitesData:
    records: list[SiteRecord]


def data_dir() -> Path:
    return Path(os.environ.get("NUCLEAR_DATA_DIR", str(DEFAULT_DATA_DIR)))


def backtest_path() -> Path:
    return Path(
        os.environ.get(
            "NUCLEAR_BACKTEST_FILE",
            str(ROOT / "backtest" / "results.json"),
        )
    )


def _read_yaml(path: Path) -> dict[str, Any]:
    if not path.exists():
        raise DataLoadError(f"missing data file: {path}")
    with path.open("r", encoding="utf-8") as handle:
        payload = yaml.safe_load(handle)
    if not isinstance(payload, dict):
        raise DataLoadError(f"{path} must contain a YAML mapping")
    return payload


def _load_sites(directory: Path) -> list[SiteRecord]:
    path = directory / "sites.csv"
    if not path.exists():
        return []
    with path.open("r", encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        records: list[SiteRecord] = []
        for row in reader:
            try:
                records.append(
                    SiteRecord(
                        site_id=row["site_id"],
                        name=row["name"],
                        region=row["region"],
                        seismic_score=float(row["seismic_score"]),
                        cooling_score=float(row["cooling_score"]),
                        grid_score=float(row["grid_score"]),
                        population_score=float(row["population_score"]),
                        source=row["source"],
                        source_date=date.fromisoformat(row["source_date"]),
                        url=row.get("url") or None,
                    )
                )
            except (KeyError, ValueError) as exc:
                raise DataLoadError(f"invalid sites.csv row: {exc}") from exc
    return records


@lru_cache(maxsize=4)
def load_data(directory: str) -> DataBundle:
    base = Path(directory)
    parameters = _read_yaml(base / "parameters.yaml")
    scenarios_path = base / "price_scenarios.yaml"
    if scenarios_path.exists():
        scenario_payload = _read_yaml(scenarios_path)
        if not parameters.get("price_scenarios"):
            parameters["price_scenarios"] = scenario_payload.get("price_scenarios")
        parameters.setdefault("data_version", scenario_payload.get("data_version"))
        parameters.setdefault("released", scenario_payload.get("released"))
    parameters.setdefault("price_scenarios", None)
    try:
        return DataBundle.model_validate(parameters)
    except Exception as exc:
        raise DataLoadError(f"data bundle failed validation: {exc}") from exc


@lru_cache(maxsize=4)
def load_sites(directory: str) -> list[SiteRecord]:
    return _load_sites(Path(directory))


def clear_data_cache() -> None:
    load_data.cache_clear()
    load_sites.cache_clear()
    source_registry.cache_clear()


@lru_cache(maxsize=4)
def source_registry(directory: str) -> list[dict[str, object]]:
    """Aggregate every cited source across parameters, presets, sites and projects."""
    bundle = load_data(directory)
    groups: dict[tuple[str, str | None, str], dict[str, Any]] = {}

    def friendly_use(path: str) -> str:
        if not path.startswith("model."):
            return path
        field = path.rsplit(".", 1)[-1]
        manual = {
            "lcoe_eur_mwh": "Alternative LCOE",
            "firming_adder_eur_mwh": "Alternative firming adder",
            "emission_factor_t_per_mwh": "Alternative emission factor",
            "nuclear_emission_factor_t_per_mwh": "Nuclear lifecycle emission factor",
            "spend_profile": "Construction spend profile",
            "ramp_start_fraction": "Ramp-up starting capacity factor",
            "capture_rate": "Baseload capture rate",
            "capacity_value_eur_kw_yr": "Capacity value",
            "carbon_price_eur_t": "Carbon price path",
            "rho_cost_build": "Cost/build correlation",
            "rho_licensing_build": "Licensing/build correlation",
            "rho_cost_licensing": "Cost/licensing correlation",
            "default_target_price_eur_mwh": "Default target price",
        }
        label = INPUT_LABELS[field].en if field in INPUT_LABELS else manual.get(field, field)
        context = ""
        tech_match = re.search(r"technologies\[(\d+)\]", path)
        fin_match = re.search(r"financings\[(\d+)\]", path)
        price_match = re.search(r"price_scenarios\[(\d+)\]", path)
        if tech_match:
            context = bundle.technologies[int(tech_match.group(1))].short_name.en
        elif fin_match:
            context = bundle.financings[int(fin_match.group(1))].name.en
        elif price_match:
            context = bundle.price_scenarios[int(price_match.group(1))].name.en
        elif ".alternative." in path:
            context = "Simplified alternative"
        return f"{context} — {label}" if context else label

    def add(
        source: str | None,
        source_date: date | str | None,
        url: str | None,
        used_by: str,
        tag: Tag | None,
    ) -> None:
        if not source:
            return
        used_by = friendly_use(used_by)
        date_text = (
            source_date.isoformat() if isinstance(source_date, date) else str(source_date or "")
        )
        key = (source, url, date_text)
        if key not in groups:
            parsed = urlparse(url or "")
            groups[key] = {
                "id": hashlib.sha1("|".join([source, url or "", date_text]).encode()).hexdigest()[:12],
                "title": source,
                "publisher": parsed.netloc or "Project data",
                "url": url,
                "date": date_text,
                "used_by": [],
                "tags": set(),
            }
        entry = groups[key]
        if used_by not in entry["used_by"]:
            entry["used_by"].append(used_by)
        if tag is not None:
            entry["tags"].add(tag.value)

    def walk(value: object, path: str) -> None:
        if type(value).__name__ in {"Parameter", "SpendProfile"}:
            add(
                getattr(value, "source", None),
                getattr(value, "source_date", None),
                getattr(value, "url", None),
                path,
                getattr(value, "tag", None),
            )
            return
        if isinstance(value, list):
            for index, item in enumerate(value):
                walk(item, f"{path}[{index}]")
            return
        if hasattr(type(value), "model_fields"):
            for field_name in cast(Any, type(value)).model_fields:
                walk(getattr(value, field_name), f"{path}.{field_name}")
            return

    walk(bundle, "model")
    for site in load_sites(directory):
        add(site.source, site.source_date, site.url, f"site:{site.name}", Tag.MEASURED)

    projects_path = Path(directory) / "projects.csv"
    if projects_path.exists():
        with projects_path.open("r", encoding="utf-8", newline="") as handle:
            for row in csv.DictReader(handle):
                add(
                    row.get("source_title")
                    or f"Project source — {row.get('name', row.get('project_id', 'unknown'))}",
                    row.get("source_date"),
                    row.get("source_url"),
                    f"project:{row.get('name', row.get('project_id', 'unknown'))}",
                    Tag.REFERENCE,
                )

    result: list[dict[str, object]] = []
    for entry in groups.values():
        entry["tags"] = sorted(entry["tags"])
        entry["used_by"] = sorted(entry["used_by"])[:24]
        result.append(cast(dict[str, object], entry))
    return sorted(result, key=lambda item: str(item["title"]).lower())


def load_backtest() -> dict[str, object] | None:
    path = backtest_path()
    if not path.exists():
        return None
    with path.open("r", encoding="utf-8") as handle:
        return cast(dict[str, object], json.load(handle))
