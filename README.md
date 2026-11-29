# Nuclear Feasibility Screening Dashboard — Italy

A conditional, uncertainty-first screening tool to evaluate the techno-economic feasibility of new nuclear capacity in Italy. Rather than producing point forecasts, it shows **what conditions would have to be true** for a nuclear project to be viable.

*Assumes unrestricted authorization and political stability. All results are conditional screening estimates (real 2026 EUR), not forecasts.*

## Purpose & What It Does
- **Technology Comparison:** Screens large LWR, light-water SMR, and advanced SMR configurations under different financing structures (merchant vs. supported) and 2026–2060 electricity price scenarios. 
- **Uncertainty-First Metrics:** Evaluates LCOE, NPV, IRR, peak funding, downside risk, and abatement costs as probability ranges rather than single headline numbers.
- **Break-Even & Sensitivity Analysis:** Identifies the exact thresholds (overnight cost, build time, WACC, capacity factor) required for financial viability and highlights which variables drive the most uncertainty.
- **Transparent Validation:** Includes an unedited historical back-test to openly show model accuracy and data limitations.

## Project Structure
- `/engine` — Core financial and Monte Carlo simulation model (Python).
- `/api` — Backend service connecting the simulation engine and data to the interface.
- `/web` — Interactive web dashboard (Italian/English, light/dark themes).
- `/data` — Versioned input parameters, electricity price scenarios, historical project references, and sources.
- `/backtest` — Historical validation scripts and unedited accuracy reports.
- `/docs` — Model specifications, data dictionary, and project documentation.
- `/scripts` & `/tests` — Data processing, validation checks, and automated testing.

## Key Caveats & Intended Use
- **No Italian reference plants:** Licensing, siting, and local development costs are analyst assumptions.
- **Scenarios, not forecasts:** Long-term electricity prices and historical Western construction benchmarks are used to frame plausible ranges, excluding political, regulatory, tax, and grid-dispatch risks.
- **Intended use:** Screening and research only. Not investment advice, regulatory guidance, or a substitute for site-specific engineering and financial due diligence.
