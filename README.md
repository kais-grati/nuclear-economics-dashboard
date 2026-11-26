# Nuclear Feasibility Screening Dashboard — Italy

A conditional, uncertainty-first screen of the techno-economic feasibility of new
nuclear capacity in Italy. It reports **what would have to be true**, not a forecast.

> **Assumes unrestricted authorization and political stability. Results are conditional
> screening estimates, not forecasts.**

Current release: **engine 1.0.0 · data 2026.11.1**. Real 2026 EUR throughout.

## What it does

- Screens large LWR, light-water SMR and advanced SMR presets against merchant or
  supported real-financing structures under low/central/high 2026–2060 price paths.
- Reports LCOE, NPV, IRR, peak funding, P(NPV < 0) and abatement cost as seeded ranges,
  never as a headline number without a P10–P90 interval.
- Shows the exact overnight-cost break-even and Brent-solved build-time, WACC and
  capacity-factor break-evens.
- Exposes one-at-a-time tornado, Sobol indices, variance by M/R/A confidence tag and
  NPV/LCOE response surfaces with a zero-NPV contour.
- Publishes a leave-one-out back-test unedited. The current data snapshot scores 66.7%
  of actuals inside P10–P90 against a ~80% target; the Credibility tab states this.

## Stack

- **Engine** — Python 3.12, NumPy/SciPy/SALib, Pydantic. Pure functions, no I/O, explicit
  equations, seeded Monte Carlo. The single source of truth for every number.
- **API** — FastAPI, cached versioned JSON contract (`/api/docs`, `/api/openapi.json`;
  frozen copy at `docs/openapi.json`).
- **Web** — React 18 + TypeScript + Vite, Tailwind CSS, Zustand, Apache ECharts,
  i18next with Italian default and English toggle, light/dark themes.
- **Data** — versioned CSV/YAML, per-parameter provenance, JSON Schemas in `data/schema`,
  and a release gate that fails on placeholders or missing sources.
- **Tooling** — pytest + hypothesis, ruff, mypy, Vitest, Playwright, GitHub Actions,
  Docker.

## Quick start

Prerequisites: Python 3.12+, Node 20+ (Node 18.19 also builds). On Debian/Ubuntu you
may need `python3.12-venv`.

```bash
python3 -m venv .venv
.venv/bin/pip install -e '.[dev]'

cd web && npm ci && cd ..

# terminal 1: API (port 8000)
.venv/bin/uvicorn api.main:app --reload

# terminal 2: UI (port 5173; Vite proxies /api to 8000)
cd web && npm run dev
```

On this machine, if another process holds 5173, Vite reports the next port. The API
also serves the production build at `http://127.0.0.1:8000` after `npm run build`.

## Docker

```bash
docker compose up --build
# open http://127.0.0.1:8000
```

The image builds the SPA, copies `web/dist` and serves it from FastAPI.

## Tests and release gate

```bash
# Python: unit/property/statistical/data/API/performance tests
.venv/bin/pytest -q

# Frontend
cd web && npm test && npm run build

# Browser flows (API running on :8000; Playwright will start it if not)
cd web && npm run test:e2e

# Reproduce data artefacts and validate the release
.venv/bin/python backtest/leave_one_out.py
.venv/bin/python scripts/release_check.py
```

The gate blocks: any parameter still marked `placeholder`; missing source/source date;
fewer than 15 project rows or fewer than 8 fit-eligible observations; missing
`data/SOURCES.md` or `data/fits.json`; schema errors; a back-test whose data version does
not match the release; and a changelog that does not mention the data version.

## Repository map

```
/engine     cash-flow model, sampling, Monte Carlo, sensitivity, break-evens, API-ready outputs
/api        FastAPI app, data loading, provenance registry
/data       parameters, price scenarios, projects, sites, fitted reference classes, schemas
/web        React/TypeScript interface and Vitest tests
/backtest   leave-one-out generator, results.json and unedited report
/docs       model specification, data dictionary, API contract, decisions, changelog, OpenAPI
/scripts    data normalisation, fit, OpenAPI export, release gate
/tests      Python test suite
```

## Data caveats

- No Italian reference project exists. Italian licensing, development and siting costs
  are analyst assumptions, not measurements.
- The pooled large-LWR cost and duration fits contain nine A/B-quality completed projects.
  Western first-of-a-kind builds sit in the upper part of the distribution; an Italian
  programme should be planned accordingly.
- The 2026 electricity price anchor is unusually high after the energy shock. Long-run
  price paths are scenarios, not forecasts.
- The model excludes political/referendum/regulatory-design risk, site-specific
  engineering, grid dispatch, tax and cancellation hazard (λ = 0 reserved for v2).

## Documents

- [Model specification](docs/model-spec.md)
- [Data dictionary](docs/data-dictionary.md)
- [API contract](docs/api-contract.md)
- [Decisions](docs/decisions.md)
- [Back-test report](backtest/report.md)
- [QA and validation report](docs/qa-report.md)
- [Changelog](docs/changelog.md)
- [Data work package](docs/data-workpackage.md)
- [Sources](data/SOURCES.md)

## Licence and intended use

Screening and research only. Not investment advice, not a regulatory finding, and not
a substitute for site-specific engineering or financing due diligence.
