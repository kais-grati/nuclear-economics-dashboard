# API contract (v1)

The TypeScript mirror of this contract lives in `web/src/api/types.ts`. The OpenAPI
schema is served at `/api/openapi.json` and `/api/docs`.

All inputs and outputs are conditional screening quantities. Money is in constant
2026 EUR. Rates and probabilities are fractions (`0.061` = 6.1%). NPV and peak funding
are expressed in **EUR million (2026)**. LCOE is **EUR(2026)/MWh**. Percentiles are
fractions of the modelled distribution unless explicitly labelled “percentile in the
reference class”, which is also a fraction (0–1).

## Endpoints

### `POST /api/run`

Request:

```json
{
  "case": {
    "preset": "large_lwr",
    "financing": "merchant",
    "price_scenario": "central",
    "target_price_eur_mwh": 100
  },
  "overrides": { "overnight_cost_eur_kw": 7000 },
  "seed": 42,
  "n_samples": 10000,
  "include_sensitivity": true,
  "include_heatmaps": true
}
```

`overrides` accepts only the keys listed by `/api/defaults/{preset}` in `inputs`.
Unknown keys are rejected with 422. Overrides can change a central value without
erasing the uncertainty width of its distribution.

Response sections:

| Section | Content |
|---|---|
| `meta` | engine version, data version, seed, n_samples, timestamp, duration, price year |
| `case` | selected case, including the effective target price |
| `resolved` | resolved central values, WACC, selected labels and the full `InputSpec[]` |
| `kpis` | LCOE, NPV, IRR, peak funding, P(NPV<0), abatement cost — each with P10/P50/P90 unless undefined |
| `distributions` | LCOE and NPV histogram bins, counts, CDF and marker values |
| `cashflow` | annual central cash-flow series in EUR million, phase boundaries in calendar years |
| `tornado` | one-at-a-time NPV impact of each uncertain input, sorted by absolute impact |
| `sobol` | first-order and total-order indices on an independent Saltelli design |
| `variance_by_tag` | variance shares attributed to M / R / A inputs (Sobol total-order basis) |
| `breakevens` | break-even overnight cost (exact), build time, WACC and capacity factor |
| `heatmaps` | four NPV/LCOE surfaces, contours and the current point |
| `comparisons` | merchant vs supported, technology vs technology, nuclear vs simplified firmed alternative |
| `warnings` | code, severity and localised message; warnings never alter the numbers |

The response is cached by the hash of the request, engine version and data version.
Repeated identical requests with the same seed are byte-for-byte reproducible except
for `meta.computed_at`, which is retained from the cached computation.

### `GET /api/defaults/{preset}`

Optional query parameters: `financing`, `price_scenario`. Returns:

- versions and release date;
- all preset, financing and price scenario summaries;
- Italian candidate sites (screening context only);
- `inputs: InputSpec[]` for the selected preset and case, each with value, default,
  bounds, unit, M/R/A tag, source, source date, URL, sample size and distribution summary;
- default simulation settings, seeds, correlations and sample sizes;
- the simplified-alternative assumptions;
- defaults for financing and price scenario.

### `GET /api/sources`

Aggregated source registry (`id`, `title`, `publisher`, `url`, `date`, `used_by`,
`tags`). Parameters, presets, sites and project rows are included.

### `GET /api/backtest`

The published leave-one-out artefact. Returns 404 until `backtest/results.json`
exists. Results are published unedited.

### `GET /api/methods`

The engine-served methodology specification: the mandatory banner, equation IDs,
bilingual equation notes and v1 assumptions. This is the source for the Methods page
content and the model version shown beside it.

### `GET /api/health`

Liveness plus engine/data version. Returns 503 if data cannot be validated.

## Errors

- `404` unknown preset, financing, price scenario or missing back-test artefact.
- `422` invalid override, distribution parameter or impossible case.
- `503` data files missing or fail Pydantic/schema validation.

The error body is FastAPI's `{"detail": ...}`.

## Numeric conventions

- LCOE uses discounted costs over discounted energy, real WACC with tax = 0 in v1.
- NPV is discounted at the case real WACC and excludes tax and financing cash flows.
- WACC = debt share × cost of debt × (1 − tax) + equity share × cost of equity.
- Peak funding is the maximum cumulative net project cash outflow.
- IRR is undefined when the annual net cash-flow profile has no sign change.
- Abatement cost uses the simplified firmed-alternative LCOE (including the firming
  adder) and the difference in emission factors.
- Break-even overnight cost uses the exact linear identity; other break-evens use Brent
  root-finding with the other drivers at their deterministic medians.
- The Monte Carlo uses scrambled Sobol sampling, a fixed seed, and a Cholesky-correlated
  trivariate normal for log cost, log build time and log licensing time. Sobol
  sensitivity indices are calculated on an independent design and are an approximation
  under correlated sampling.
- Cash flows are aggregated annually; discounting is monthly-compounded at each
  payment window. This is an explicit performance decision recorded in
  `docs/decisions.md`.
