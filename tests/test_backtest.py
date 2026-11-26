from __future__ import annotations

import csv
from pathlib import Path

import pytest
import yaml

from backtest import leave_one_out


def test_leave_one_out_backtest_shape(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    projects = tmp_path / "projects.csv"
    fields = [
        "project_id",
        "name",
        "country",
        "reactor_type",
        "net_MWe",
        "quality_flag",
        "normalized_cost_2026EUR_per_kW",
        "actual_duration_years",
        "source_url",
        "source_date",
        "cost_basis",
        "fit_eligible",
    ]
    names = [
        "Vogtle 3",
        "Vogtle 4",
        "Flamanville 3",
        "Olkiluoto 3",
        "Barakah 1",
        "Barakah 2",
        "Watts Bar 2",
        "Mochovce 3",
        "Shin-Kori 3",
        "Novovoronezh II-1",
        "Leningrad II-1",
        "Tianwan 3",
    ]
    with projects.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        for index, name in enumerate(names):
            writer.writerow(
                {
                    "project_id": f"p{index}",
                    "name": name,
                    "country": "XX",
                    "reactor_type": "PWR",
                    "net_MWe": 1100,
                    "quality_flag": "A",
                    "normalized_cost_2026EUR_per_kW": 5000 + index * 350,
                    "actual_duration_years": 7 + (index % 6),
                    "source_url": f"https://example.com/{index}",
                    "source_date": "2026-01-01",
                    "cost_basis": "overnight",
                    "fit_eligible": "true",
                }
            )
    parameters = tmp_path / "parameters.yaml"
    parameters.write_text(
        yaml.safe_dump({"data_version": "test-data-1"}), encoding="utf-8"
    )
    monkeypatch.setattr(leave_one_out, "PROJECTS", projects)
    monkeypatch.setattr(leave_one_out, "PARAMETERS", parameters)
    monkeypatch.setattr(leave_one_out, "OUTPUT", tmp_path / "results.json")

    payload = leave_one_out.build_backtest()
    assert payload["data_version"] == "test-data-1"
    assert len(payload["projects"]) == len(names)
    for project in payload["projects"]:
        assert 0.0 <= project["cost_percentile"] <= 1.0
        assert 0.0 <= project["duration_percentile"] <= 1.0
        assert project["predicted_cost_p50"] > 0
    assert payload["class_summary"][0]["n_projects"] == len(names)
    assert 0.0 <= payload["targets"]["share_inside_p10_p90"] <= 1.0
