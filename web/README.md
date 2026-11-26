# Nucleare / Italia — web dashboard

React 18 + TypeScript + Vite frontend for the conditional nuclear feasibility
screening model. Italian is the default locale; English is available from the case
bar. All financial numbers are rendered directly from the frozen API contract in
`src/api/types.ts`; the frontend does not compute LCOE, NPV, IRR, peak funding or
break-evens.

## Run

```bash
npm ci
npm run dev        # http://localhost:5173, proxies /api to http://localhost:8000
npm run typecheck  # tsc --noEmit
npm test           # Vitest + Testing Library + jest-axe
npm run build      # tsc --noEmit && vite build
npm run test:e2e   # Playwright against the built app and live API
```

`VITE_API_BASE` may point at an API origin (for example `http://localhost:8000`);
when unset the app uses the Vite proxy and relative `/api` requests.

## Structure

- `src/api/` — frozen types and typed fetch client.
- `src/stores/useCaseStore.ts` — Zustand case state, 150 ms debounced recompute,
  URL/scenario state, request invalidation, stale-result handling.
- `src/components/charts/` — ECharts chart components with accessible data tables,
  PNG/SVG/CSV export, and per-chart table toggles.
- `src/views/` — Overview, Break-even, Risk, Compare, Credibility, Methods.
- `src/components/PrintSummary.tsx` — print-only one-page summary (banner, case,
  KPIs, break-evens, three charts, confidence, provenance). It is rendered offscreen
  so charts are ready when `window.print()` is called.
- `src/test/fixtures/case.ts` — typed fixture used only by component tests; it is
  not imported by the application.

## Display conventions and unresolved API assumptions

- API units are normalised for display: underscores become spaces,
  `million` becomes `m`, `MW` is shown as `MWe`, and monetary units receive the
  API price year (for example `EUR_2026_million` → `EUR 2026 m`).
- Unit `fraction` is displayed as a percentage for KPIs, ranges, heatmap axes and
  tooltips. Inputs with `display: "percent"` are edited as percentages and sent as
  fractions; a dimensionless input with unit `fraction` but `display: "number"`
  (for example the siting multiplier) is shown as a fraction, not a percentage.
- The API returns capex and opex as positive magnitudes while `net` is signed.
  Charts present capex/opex as negative outflows for an honest cash-flow profile;
  the underlying API values are otherwise untouched and the net line uses the API
  value directly.
- P(NPV<0) and IRR are assumed to be fractions when the API unit is `fraction`.
  Bare `irr`/`wacc` fields in comparison objects are treated adaptively:
  magnitudes ≤ 1.5 are read as fractions, larger values as percentage points.
- Fractional phase boundaries are rounded only in visible year labels; phase widths
  use the unrounded durations.
- The simplified alternative is displayed as base LCOE plus firming adder. The API
  does not model NPV, IRR or peak funding for that alternative; the comparison table
  shows em dashes for those cells and a note explains why.
- The target price is a case control, exposed both in Break-even and in the Market
  input group; both controls are linked to the same case field.
- No fallback numbers are fabricated. If `/api/defaults` or `/api/run` is
  unavailable the app shows a designed error state with retry guidance.

## Browser tests

`npm run test:e2e` runs Playwright against the production build served by the real
FastAPI app and release data. It covers the banner, financing recomputation, locale
switch, tab navigation, phone read-only mode and the mandatory disclaimer in the
results CSV, chart SVG and scenario JSON exports. Locally, an already-running API on
port 8000 is reused. In CI, Playwright starts the API via `.venv/bin/uvicorn` after the
production build. The test harness pins `@playwright/test` 1.55.1.

## Known limitations

- Heatmap PNG/SVG exports include the chart but not the HTML colour-scale legend below
  it; the on-screen chart, accessible data table and CSV carry the values. This is a
  deliberate v1 limitation rather than a hidden extra scale.
- The print summary is one A4 landscape page at the default 1440px desktop layout; very
  long translated labels could push the footer in a different language/font fallback.
