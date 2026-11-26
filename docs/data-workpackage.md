# Data work package — version 2026.11.1 (released 2026-11-26)

This note documents the data choices behind `data/projects.csv`, `data/parameters.yaml`,
`data/price_scenarios.yaml`, `data/sites.csv` and the fit artefact `data/fits.json`.
Money is **constant 2026 EUR**; physical units are MW, years and fractions.

## 1. Project reference class

`data/projects.csv` contains **19 projects**: 16 completed or commissioning projects and
3 under-construction projects displayed for context. Required columns are present for
every row; `status`, `fit_eligible`, `duration_fit_eligible`, `idc_treatment` and the
normalisation columns are additional.

| Item | Value |
|---|---|
| Project rows | 19 |
| Completed / commissioning | 16 |
| Under construction (excluded from fits) | 3 (Hinkley Point C, Sizewell C, Akkuyu) |
| Quality A | 2 (Flamanville 3, Kudankulam 1&2) |
| Quality B | 10 |
| Quality C (display only) | 7 |
| Cost-fit eligible A/B | 9 |
| Duration-fit eligible A/B | 9 |

The fitted large-LWR reference class is the **nine modern A/B completed projects**:
Vogtle 3&4, Flamanville 3, Olkiluoto 3, Barakah 1-4, Watts Bar 2, Mochovce 3&4,
Shin-Kori 3&4, Shin-Hanul 1&2 and Kudankulam 1&2. Watts Bar 1 is displayed as a
B-quality data point but is excluded from both fits: most of its cost basis is
1970s-80s and its 22.9-year construction included a seven-year suspension. Quality C
rows (Novovoronezh II, Leningrad II-1, Tianwan 3&4, Sanmen 1&2, Taishan 1&2,
Fuqing 5&6, Akkuyu) are never fit-eligible.

### Fitted parameters (`data/fits.json`)

| Metric | n | Median | sigma_log | P10-P90 |
|---|---:|---:|---:|---:|
| Overnight cost, EUR_2026/kW | 9 | **4,525** | **0.624** | 2,033-10,070 |
| Construction duration, years | 9 | **12.62** | **0.280** | 8.82-18.06 |

`country_prior_units_last_20y` is an approximate count of units that started
construction or were operating in the country in the 20 years before the project's
construction start, read from the WNA/IAEA reactor tables. It is descriptive context, not
a fit input. `announced_duration_years` is the rounded original schedule from the project
disclosure (planned commercial operation minus construction start); where the source did
not state a duration, the planned date is used.

The pooled class mixes western first-of-a-kind builds, Korean export builds and
Indian state construction. The western-OECD subgroup (Vogtle, Flamanville, Olkiluoto,
Watts Bar 2, Mochovce) has n=5, median **EUR 6,898/kW**, sigma_log 0.416, and a
13.98-year duration median. Because n=5 < 8, the subgroup is descriptive only and the
preset uses the pooled n=9 fit. The preset warnings and this note make clear that an
Italian first-of-a-kind programme should be planned in the upper half of the pooled
distribution. No Italian project exists, so there is no Italy-specific reference row.

The fit is log-normal by the mean and sample standard deviation (ddof=1) of natural
logarithms; the median is `exp(mean(log x))`. Leave-one-out medians and sigmas are in
`fits.json`; no single project moves the cost median by more than about 15%.

## 2. Cost normalisation

The deterministic script is `scripts/normalise_projects.py`; it writes the normalised
columns and calls `scripts/fit_reference_class.py` to regenerate `data/fits.json`.

1. **Unit cost.** `actual_cost` is in **billions of local currency** and is divided by
   net capacity (`net_MWe`) to obtain local currency per kW. This is stated in the
   `cost_unit` column; the Korean rows use KRW billions (e.g. KRW 7,500bn = KRW 7.5tn).
2. **FX.** ECB annual average reference rates (`data/reference/fx_annual.csv`). EUR rows
   use 1.0. The 1996 USD cost of Watts Bar 1 uses the 1999 ECB rate as a synthetic-euro
   proxy because the ECB series starts in 1999. The 2026 GBP costs of Hinkley and Sizewell
   use the 2025 average because a 2026 annual average does not yet exist. Both proxies are
   flagged in the reference table.
3. **Inflation.** Euro-area HICP (EA19, all items, 2015=100) annual averages from
   Eurostat (`data/reference/hicp_ea_2015_100.csv`). 2026 uses the 2025 actual times
   1.03, the ECB September 2026 staff projection of 3.0% HICP inflation for 2026. This is
   a projection; October 2026 Italian inflation was higher, so 2026 EUR values may be
   slightly understated.
4. **IDC.** Costs quoted as including interest during construction are converted to an
   overnight-equivalent:
   - Kudankulam: the CAG-reported IDC of INR 3,286 crore is subtracted directly.
   - Other total-including-IDC rows: divide by `1 + 0.05 * min(T, 20) / 2`, the approximate
     interest factor for a linear spend profile at a **5% real** discount rate over T years.
     This is an analyst assumption of roughly +/-10-15% on affected rows, not a project
     disclosure. `idc_factor` is recorded per row.
   - Overnight rows are not adjusted.
5. **Overrun ratios.** `actual / announced`, only when both exist and are in the same
   currency. Missing announced values are left blank rather than imputed; Chinese EPR and
   AP1000 rows often have no comparable announced total, and Leningrad II-1 has an
   analyst-allocated cost.
6. **Duration.** From `construction_start` to `duration_end_date` (project completion
   milestone). For multi-unit projects this is the last unit's commercial operation or
   grid connection, not the first. Suspended-then-resumed projects use the effective
   restart date (Watts Bar 2: 2007; Mochovce: June 2009) and say so in `notes`.
   Under-construction projects have no actual duration.

Key cost-basis caveats: Vogtle is an owner's estimate including IDC; Flamanville is an
audit construction cost excluding financing; Olkiluoto is a trade-press total including
financing and vendor losses; Barakah is a financing package including IDC and initial
fuel; Watts Bar 2 is a completion cost excluding pre-1985 sunk costs and financing;
Kudankulam is an audited total with reported IDC; the Chinese and Russian rows are
state-approved or state-reported estimates, not market audits.

## 3. Parameter bundle

`data/parameters.yaml` validates against `engine.models.DataBundle` when
`price_scenarios` is merged from `data/price_scenarios.yaml`. Three technology presets
are provided: `large_lwr`, `lwr_smr`, `advanced_smr`.

- **Large LWR:** fitted cost median 4,525 EUR_2026/kW (sigma_log 0.624, n=9), fitted
  duration median 12.62 years (sigma_log 0.280, n=9). The former 8,000 EUR/kW / 0.30 and
  9-year development placeholders are gone. The fitted values are tagged **R**
  (reference class), not M, because the distribution is a fit rather than a direct
  measurement.
- **LWR SMR:** 470 MWe Rolls-Royce SMR class, 6,200 EUR_2026/kW median (sigma 0.30),
  5-year build. Vendor target evidence, tagged A, no completed unit.
- **Advanced SMR:** 300 MWe BWRX-300 class, 10,500 EUR_2026/kW median (sigma 0.45),
  7-year build. Anchored on Darlington and Clinch River first-of-a-kind budgets, tagged A,
  no completed unit. The P90 exceeds 20,000 EUR/kW.
- **Capacity factor:** lognormal median 0.84, sigma 0.06, just above the 83% global
  fleet average in 2024 (WNA/IAEA PRIS), replacing the former fixed 0.85 placeholder.
- **Fuel, O&M, decommissioning:** NEA/IEA 2020, Lazard 2025 and NEA 2016 ranges, tagged R
  where literature-based and A where scaled to SMRs.
- **Financing:** **v1 uses a zero tax rate by engine convention** (pre-tax screening;
  field retained for v2). Merchant WACC = 6.525% real (55% debt at 4.5% real, 45% equity
  at 9.0% real). Supported WACC = 5.0% real (75% debt at 4.0% real, 25% equity at 8.0%
  real). Cost-of-capital inputs are analyst assumptions informed by Banca d'Italia and
  Damodaran data.
- **Simulation correlations:** 0.45 cost-build, 0.30 licensing-build, 0.20 cost-licensing,
  tagged A with prior evidence cited.
- **Tags:** no Parameter is tagged M in v1. Direct measurements live in
  `data/projects.csv`; the fitted large-LWR distributions are tagged R because they are
  reference-class fits rather than a single measured value, and every remaining input is
  tagged A where it is an analyst assumption or R where it comes from a published study.
- **Alternative:** CCGT comparator at 95 EUR_2026/MWh plus a 25 EUR/MWh firming adder;
  emission factors 0.35 tCO2/MWh (gas) and 0.012 tCO2/MWh (nuclear lifecycle).

## 4. Price scenarios

`data/price_scenarios.yaml` has low, central and high scenarios with six points each
(2026, 2030, 2035, 2040, 2050, 2060), in constant 2026 EUR/MWh. The 2026 anchor is
EUR 150/MWh: the 2025 PUN averaged EUR 115.94/MWh (GME), while the 2026 January-October
average was about EUR 154/MWh (Politecnico di Milano, reported 24 Nov 2026). Long-run
points are scenarios, not forecasts:

| Scenario | 2026 | 2030 | 2035 | 2040 | 2050 | 2060 | Capture | Capacity value | Carbon |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Low | 150 | 90 | 70 | 60 | 55 | 55 | 0.82 | 25 EUR/kW-yr | 40 EUR/t |
| Central | 150 | 110 | 95 | 90 | 85 | 85 | 0.90 | 50 EUR/kW-yr | 85 EUR/t |
| High | 150 | 135 | 125 | 120 | 115 | 115 | 0.95 | 75 EUR/kW-yr | 130 EUR/t |

## 5. Sites

`data/sites.csv` contains eight candidate **areas**, all former or existing nuclear or
industrial sites: Montalto di Castro, Caorso, Trino, Latina, Garigliano, Porto Tolle,
Portoscuso and Brindisi. Scores are 0-1 and higher is better. Each score has its own
source/date/URL: INGV MPS04 for seismic hazard, ISPRA for cooling/water context, Terna's
critical-areas atlas for grid, and ISTAT municipal data for population. These are
national-scale screening judgements, **not** site-specific engineering, seismic
microzonation, cooling-water permitting or grid studies, and none is a project commitment.

## 6. Validation and reproduction

Validated with the project venv:

- `data/parameters.yaml` + `data/price_scenarios.yaml` merge into a valid
  `engine.models.DataBundle` (3 technologies, 2 financings, 3 price scenarios).
- `data/parameters.yaml`, `data/price_scenarios.yaml`, `data/projects.csv`,
  `data/sites.csv` and `data/fits.json` validate against the JSON Schemas in
  `data/schema/`.
- `scripts/normalise_projects.py --check` reproduces every computed column.

Reference-class membership is explicit in `scripts/fit_reference_class.py`
(`LARGE_LWR_IDS`); a new project must be added there and marked `fit_eligible` before
it enters the fit.

```bash
.venv/bin/python scripts/normalise_projects.py --write
.venv/bin/python scripts/normalise_projects.py --check
.venv/bin/python scripts/fit_reference_class.py
```

## 7. Known limitations

- **No Italian reference project.** Italian licensing, siting and first-of-a-kind costs
  are analyst assumptions, not measurements.
- **Cost-basis heterogeneity.** Overnight, total-including-IDC and financing-package
  costs are mixed after normalisation; the modelled IDC factor is an assumption.
- **State-reported costs.** Chinese and Russian rows are quality C and excluded from fits;
  they are displayed but should not be read as market-audited outturns.
- **Small samples.** The pooled cost and duration fits have n=9 (above the 8-row floor but
  small); the western subgroup has n=5 and is descriptive only. Leave-one-out ranges are
  reported.
- **Capacity factors.** The 0.84 median is a global fleet statistic, not an Italian
  new-build projection; Italy's load-following duty could reduce it.
- **SMR values.** No light-water or advanced SMR of these classes has completed
  construction. Their distributions are pre-commercial estimates, clearly tagged A.
- **Price scenarios.** The 2026 energy shock makes the starting point unusually high and
  the long-run path unusually uncertain; the scenarios bracket a wide range rather than
  claim a forecast.
- **HICP 2026.** The 3.0% projection may understate the 2026 annual average given the
  October 2026 inflation outturn; this affects all 2026 EUR values by a few percent.
