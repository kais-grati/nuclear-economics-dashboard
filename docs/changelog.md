# Changelog

All dates are 2026. Data version `2026.11.1` is the first release data snapshot.

## v1.0.0 — 2026-11-26

### Engine

- Conditional LCOE, NPV, IRR, peak-funding, abatement-cost and break-even calculations
  with a pure, typed Python engine.
- Seeded correlated Monte Carlo (default 10,000 paths), Gaussian-copula correlation
  across cost, build time and licensing time, and fixed-sample presets (5,000 / 50,000).
- One-at-a-time tornado, Saltelli/Sobol first-order and total indices, variance shares by
  M/R/A tag and four deterministic response-surface heatmaps with zero-NPV contours.
- Merchant vs supported financing, technology comparison and a simplified firmed-
  alternative comparison.
- Leave-one-out back-test artefact and report. Release data 2026.11.1 scores **66.7%** of
  actuals inside P10–P90 against the ~80% target; published unedited.

### Data — 2026.11.1

- 19 reference-class projects (16 completed/commissioning, 3 under construction); 9
  cost-fit and 9 duration-fit A/B observations after excluding Watts Bar 1 and quality C.
- Large-LWR cost fit median EUR 4,524.5/kW (2026), sigma_log 0.624; duration median
  12.62 years, sigma_log 0.280.
- Three technology presets; no development placeholders.
- Low/central/high real price scenarios anchored in 2026 and projected to 2060.
- Eight Italian site-context records. Site scores are not economic drivers.
- Full per-parameter and per-project provenance in `data/SOURCES.md`.

### API

- Frozen FastAPI contract with run caching keyed by input, engine version and data
  version; schema at `docs/openapi.json`.
- Defaults, source registry, engine-served methods and back-test endpoints.

### Interface

- Italian-first React/TypeScript dashboard with English toggle, light/dark themes, input
  provenance, confidence tags, distribution and cash-flow views, break-evens, risk
  surfaces and credibility tab.
- Every chart: table view and PNG/SVG/CSV export. PDF one-page summary via print.
- Shareable URL-encoded case; scenario JSON save/load.

### Validation

- Hand-computed golden cases, linearity identity, closed-form capital-recovery
  cross-check, property tests, correlation tests, data/schema tests, API contract tests
  and a 10,000-path performance budget.
- Release gate blocks placeholders, missing provenance, too few fit-eligible projects,
  missing back-test artefact and schema violations.
