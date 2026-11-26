# Data dictionary

Data version: **2026.11.1** · price year **2026** · currency **EUR**

Every input in `/data` is versioned and accompanied by a unit, a confidence tag, a
source and a source date. Any data change must increment `data_version`, update this
release's changelog and be reproducible from the committed raw inputs.

## Confidence tags

| Tag | Meaning | UI treatment |
|---|---|---|
| **M** | Measured or directly published observation | Square badge + source popover |
| **R** | Reference-class estimate derived from completed or reported projects | Round badge + source popover + sample size |
| **A** | Analyst assumption or forward-looking judgement | Distinct-shaped badge + source/rationale |

`status` is `sourced` or `placeholder`. **No placeholder may be shipped.** Development
fixtures live only in tests; the release gate in `scripts/release_check.py` fails closed.

Distribution types accepted by the typed schema:

- `fixed` — `value`;
- `lognormal` — `median`, `sigma_log`;
- `normal` — `mean`, `sd`;
- `triangular` — `low`, `mode`, `high`;
- `beta` — `mean`, `sd` (converted to α/β) or `beta_alpha`, `beta_beta`.

Optional `min_value`/`max_value` bound every draw.

## `data/parameters.yaml`

Root keys:

| Field | Type | Description |
|---|---|---|
| `data_version` | string | Release data version. Any change requires a bump. |
| `price_year` | integer | 2026. |
| `currency` | string | EUR. |
| `released` | date | Release date. |
| `technologies` | array | Three presets: `large_lwr`, `lwr_smr`, `advanced_smr`. |
| `financings` | array | `merchant`, `supported`. |
| `simulation` | object | Correlation settings, seed defaults, sample presets, target price, Sobol base size. |
| `alternative` | object | Simplified firmed-alternative assumptions. |

Each technology preset contains:

| Field | Unit | Description |
|---|---|---|
| `capacity_mwe` | MWe | Net capacity **per unit**. |
| `units` | count | Number of identical units in the project. |
| `lifetime_years` | years | Operating life. |
| `overnight_cost_eur_kw` | EUR 2026/kW | Overnight capital cost; uncertain distribution. |
| `build_time_years` | years | Construction duration. |
| `licensing_time_years` | years | Licensing and development duration before construction. |
| `development_cost_eur_kw` | EUR 2026/kW | Licensing/development expenditure, spread evenly over licensing. |
| `capacity_factor` | fraction | Steady-state net capacity factor. |
| `ramp_years` | years | Ramp-up period from the starting CF to steady state. |
| `ramp_start_fraction` | fraction | CF in the first operating year. |
| `fixed_om_eur_kw_yr` | EUR 2026/kW-yr | Fixed O&M. |
| `variable_om_eur_mwh` | EUR 2026/MWh | Variable O&M. |
| `fuel_eur_mwh` | EUR 2026/MWh | Fuel cycle cost. |
| `decommissioning_eur_kw` | EUR 2026/kW | Decommissioning and waste provision (sinking fund). |
| `spend_profile` | fractions | S-curve construction spend, fractions summing to 1. |
| `siting_cost_multiplier` | factor | Explicit site-cost multiplier (not inferred from scores). |
| `reference_class` | object | Class name, sample size, source and notes. |
| `warnings` | array | Bilingual technology-specific warnings. |

Financing presets:

| Field | Unit | Description |
|---|---|---|
| `debt_share` | fraction | Share of debt in the real WACC. |
| `cost_debt` | fraction | Real cost of debt. |
| `cost_equity` | fraction | Real cost of equity. |
| `tax_rate` | fraction | Zero in v1; retained for v2. |

Simulation settings:

| Field | Description |
|---|---|
| `rho_cost_build` | Correlation of log overnight cost and log build time. |
| `rho_licensing_build` | Correlation of log licensing time and log build time. |
| `rho_cost_licensing` | Correlation of log cost and log licensing time. |
| `default_seed` | 42. |
| `default_samples` | 10,000. |
| `fast_samples` | 5,000. |
| `high_precision_samples` | 50,000. |
| `default_target_price_eur_mwh` | Default break-even target price. |
| `sobol_base_samples` | Saltelli base size. |
| `confidence_threshold_a_share` | 0.5. |

## `data/price_scenarios.yaml`

| Field | Unit | Description |
|---|---|---|
| `id` | string | `low`, `central`, `high`. |
| `prices` | EUR 2026/MWh by year | Real wholesale baseload path to 2060; flat thereafter. |
| `capture_rate` | fraction | Baseload capture rate applied to wholesale price. |
| `capacity_value_eur_kw_yr` | EUR 2026/kW-yr | Optional capacity payment. |
| `carbon_price_eur_t` | EUR 2026/t | Reference carbon path (shown in context; not added to NPV). |

The central path is the official first-load market anchor. All points carry source,
source date and tag at input level through the enclosing parameter records.

## `data/projects.csv`

One row per project/plant, not one per identical unit. Required fields:

| Field | Description |
|---|---|
| `project_id` | Stable slug. |
| `name`, `country`, `reactor_type`, `vendor` | Identity. |
| `net_MWe` | Total net electrical capacity of the project row. |
| `first_unit_in_country` | True/False. |
| `country_prior_units_last_20y` | Count. |
| `construction_start`, `grid_connection`, `commercial_operation` | ISO dates where known. |
| `announced_cost`, `announced_cost_year`, `actual_cost` | Local currency, stated basis. |
| `cost_currency`, `cost_basis`, `price_year` | Cost basis and nominal year. |
| `normalized_cost_2026EUR_per_kW` | Derived by the deterministic pipeline. |
| `announced_duration_years`, `actual_duration_years` | Construction duration. |
| `source_url`, `source_date` | Row-level provenance. |
| `quality_flag` | A/B/C. Class C is displayed but excluded from fits. |
| `notes` | Caveats, basis, data vintage. |
| `status` | `completed`, `commissioning`, `under_construction`, etc. |
| `fit_eligible` | Whether the row enters cost fits. |
| `duration_fit_eligible` | Whether the row enters duration fits. |
| `idc_treatment` | `none`, `reported`, or `modelled`. |
| `normalized_cost_2026EUR_per_kW_pre_idc` | Where relevant, the pre-IDC normalised value. |

### Normalisation pipeline

`scripts/normalise_projects.py`:

1. Converts reported cost from local currency to EUR using historical FX for the cost
   year from `data/reference/fx_annual.csv`.
2. Inflates to 2026 EUR with the euro-area construction/general price index recorded in
   `data/reference/hicp_ea_2015_100.csv`, or a documented construction-cost index where
   available. The chosen index is recorded per row.
3. Removes interest during construction where the source allows; otherwise records
   `idc_treatment = modelled` and retains the pre-IDC normalised value. Rows that cannot
   be put on an overnight-equivalent basis are class C / excluded from fits.
4. Calculates overrun ratios of actual vs announced cost and duration.
5. Assigns quality flags A/B/C from source quality, basis clarity and completeness.
6. Recomputes all derived fields deterministically; no manual editing of output columns.

### Fits

`scripts/fit_reference_class.py` estimates:

`μ̂ = mean(ln x)`, `σ̂² = Σ(ln x − μ̂)² / (m − 1)`

for cost and duration by class, reports `m`, and applies a documented small-sample
variance widening when `m < 8`. `data/fits.json` records inputs, parameters and sample
sizes. The back-test refits without each project in turn.

## `data/sites.csv`

Screening context only. Fields: `site_id`, `name`, `region`, four 0–1 scores
(`seismic_score`, `cooling_score`, `grid_score`, `population_score`), `source`,
`source_date`, `url`. These scores are **not** converted into NPV or LCOE; the explicit
siting multiplier is the only site-cost lever in v1.

## `data/SOURCES.md`

The human-readable source registry. Every source used in YAML/CSV must appear with
publisher, title, URL, publication date and what it supports. The API `/api/sources`
endpoint derives the same registry programmatically.

## Versioning and release

- `data_version` is included in every run provenance.
- Cached results are keyed by data version and engine version.
- `scripts/release_check.py` validates schema, provenance, project counts, fit sample
  sizes, absence of placeholders, changelog mention and the back-test artefact.
- Old data versions remain reproducible by checking out the tagged release.
