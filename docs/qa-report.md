# QA and validation report — v1.0.0 / data 2026.11.1

Environment: Linux, Python 3.12.3, Node 18.19.1, Chromium 140 (Playwright 1.55.1),
release data 2026.11.1.

## Test results

| Suite | Result |
|---|---|
| Python pytest (engine, API, data schema/release, back-test, performance, OpenAPI freeze) | 34 passed |
| Ruff | clean |
| mypy `engine api` | clean |
| Vitest + Testing Library + jest-axe | 21 passed in 4 files |
| Playwright flows | 6 passed (banner, financing recompute, locale, exports, tabs, phone, popover overlay) |
| Production `npm audit --omit=dev` | 0 vulnerabilities |
| Back-test reproduction | 9 projects, 66.7% inside P10–P90, published unedited |

## Performance

- Full engine run at 10,000 paths with sensitivity and four heatmaps: **0.80 s** in the
  reference environment; the automated budget test enforces < 3 s.
- Browser first render / API run in local Playwright: approximately 1 s for the initial
  case after the production build.

## Accessibility

A full-page axe 4.10.2 audit of all six tabs in dark mode and the Overview in light mode
returned **zero** WCAG 2.1 A/AA violations. Component-level jest-axe tests cover the
banner, KPI strip and input row. Keyboard focus, skip link, chart aria labels, table
alternatives, visible focus rings and non-colour confidence badges are present.

## Print / export checks

- A4 landscape print output is **one page** in Chromium with the banner, case definition,
  KPI ranges, two distribution charts, cumulative cash chart, all four break-evens,
  confidence/versions and footer disclaimer.
- Results CSV, chart SVG, PNG and scenario JSON were downloaded through Playwright. The
  result CSV, chart SVG and scenario JSON contain the mandatory disclaimer text; the
  PNG is rasterised from the same disclaimed SVG.
- Every ChartCard exposes table view, PNG, SVG and CSV; chart CSV inherits the disclaimer
  through the shared download helper.

## Back-test

The leave-one-out result is not a success on its own target:

- 66.7% of scored actuals inside P10–P90 vs an approximately 80% target.
- Vogtle and Flamanville are in the upper cost tail; Olkiluoto is in the duration upper
  tail but mid-range on cost; Barakah is mid/lower cost and very fast on duration.
- The result is shown in Credibility and `backtest/report.md` without adjustment.

## Known limitations

- Heatmap PNG/SVG exports omit the HTML colour-scale legend beneath the on-screen map;
  the map, table view and CSV carry the values.
- Dev/test tooling still reports moderate/high advisories in Vite/esbuild/Vitest/tinypool
  when auditing *all* dependencies. Production dependencies audit clean. The app is a
  static build served by FastAPI; the dev server is not a production component.
- The model remains a conditional screen; no claim of feasibility, forecast or
  investment advice is made.
