# Decisions log

Every assumption or implementation choice not fixed by the build plan is recorded here.
Dates are decision dates, not data dates.

## D-01 — Default first-load case is merchant financing

**Decision:** The interface opens on the merchant financing preset, central price
scenario and large-LWR technology preset.

**Why:** A screen that assumes public support is not a neutral starting point. The
merchant case makes the support requirement visible immediately; the supported case is
one click away. The plan left this open and required a decision before M2.

## D-02 — Official market anchor is the central PNIEC-consistent path, cross-checked with
Terna and GME

**Decision:** The central price scenario is the official default. Low and high bounds are
constructed around it; the underlying points and sources are recorded in
`data/price_scenarios.yaml` and `data/SOURCES.md`.

**Why:** PNIEC is the Italian planning reference; Terna and GME provide the market
cross-check. Using a single vendor or Lazard price path would mix jurisdictions and
vintages.

## D-03 — Historical cost inflation uses euro-area HICP

**Decision:** The normalisation pipeline converts local-currency costs at historical
ECB annual FX rates and inflates them to constant 2026 EUR with euro-area HICP. No
single construction-cost index covers the full cross-country reference class with a
consistent methodology; using different national indices would introduce incomparable
deflators. The chosen index and base year are recorded per row.

**Why:** A common deflator is more defensible for a pooled cross-country fit than
mixing national construction indices. The limitation is disclosed; a construction-cost
index can be tested as a v2 sensitivity.

## D-04 — Advanced SMRs carry wide priors, an explicit warning and no back-test fit

**Decision:** The advanced-SMR preset uses published design/vendor evidence with wide
uncertainty and tag A or R where appropriate. It is excluded from back-tests because no
completed reference units exist.

**Why:** Fabricating a tight distribution from no observations would create false
confidence. The UI shows the limitation.

## D-05 — Alternative portfolio comparison stays simplified

**Decision:** v1 compares nuclear LCOE with a parameterised alternative LCOE plus a
firming adder. It does not model dispatch, storage duration, portfolio buildout or
system costs.

**Why:** A simplified comparator is honest and auditable. A pseudo-dispatch model with
unvalidated assumptions would be worse than a labelled simplification.

## D-06 — Annual cash-flow buckets with monthly-compounded discounting

**Decision:** The engine aggregates annual revenue, O&M, fuel, provisions and capital
into annual buckets, but applies monthly-compounded discount factors at the midpoint of
each payment window. Monthly instalments are used for operating cash flows; construction
and licensing use the monthly-compounded factor at each phase-window midpoint.

**Why:** Ten thousand correlated paths with full monthly vectors are possible but far
more memory-intensive. This preserves the economic timing of the discounting while
keeping the default run interactive (under one second on a standard laptop in the
reference environment). The closed-form cross-check test and the cash-flow profile use
the same convention. A fully monthly vector path is a v2 change if tested to add
material accuracy.

## D-07 — IRR is undefined when the annual net profile has no sign change

**Decision:** The engine searches for a root in the annual net cash-flow profile over a
wide admissible rate interval. If no sign change exists, IRR is excluded from the median
and the report states the undefined share.

**Why:** Reporting a made-up sign or a 0% placeholder would violate the uncertainty-first
rule.

## D-08 — Sobol indices are computed on an independent design

**Decision:** Headline sampling is correlated (cost, build time, licensing time).
Variance-based sensitivity uses an independent Saltelli design; the methods page discloses
the approximation. Tornado and break-evens use deterministic medians.

**Why:** Standard Sobol estimators require independent inputs. Pretending correlated
inputs are independent would silently misstate attribution. The independent design is a
documented approximation, not a hidden correction.

## D-09 — Site scores are screening context, not an economic driver in v1

**Decision:** Italian site scores are displayed to frame siting context. They do not
change LCOE or NPV in v1. The only site-related economic input is an explicit, editable
siting cost multiplier.

**Why:** Mapping seismic/cooling/grid/population scores to costs without a validated
engineering function would manufacture precision. The multiplier is transparent and
can be stress-tested.

## D-10 — Tax is zero in v1

**Decision:** The WACC tax shield is disabled (`τ = 0`). The field remains in the model.

**Why:** v1 is a pre-tax real screen; Italian tax treatment of new nuclear is not settled.
This is disclosed on the Methods page and in every export.

## D-11 — No placeholder values may be presented as results

**Decision:** Release validation fails if any parameter has `status: placeholder`, missing
source/date, fewer than eight fit-eligible projects, or no published back-test.

**Why:** The plan's non-negotiable principle. Development fixtures are confined to tests.

## D-12 — Italian first, English second

**Decision:** Italian is the default interface locale and number format (`1.234,5`);
English is available from first load. Data labels are bilingual in the engine/API.

**Why:** The product is an Italian screening instrument; translation is not an afterthought.

## D-13 — IDC is stripped with a transparent approximation when not disclosed

**Decision:** If a source discloses interest during construction, it is subtracted
directly. If the cost is quoted on a total-including-IDC basis without a disclosed IDC
figure, the pipeline divides by `1 + 0.05 × min(T, 20) / 2` and records
`idc_treatment = modelled`. The factor assumes a linear spend profile and a 5% real
rate. The pre-IDC normalised value is retained.

**Why:** Excluding every project without a disclosed IDC split would leave too few
observations; including total-with-IDC values unadjusted would overstate overnight
costs. The approximation is simple, auditable and flagged. Rows that cannot be put on
an overnight-equivalent basis are kept outside the fits.

## D-14 — Distribution charts use linked histogram and CDF panels, not a dual axis

**Decision:** LCOE and NPV distributions render as a histogram panel with a CDF panel
directly beneath it, sharing the x-axis and P10/P50/P90 markers. The CDF is not drawn on
a second y-axis over the histogram.

**Why:** The visual specification bans dual axes. A CDF overlay on a count axis would
either use a second y-scale (banned) or rescale the cumulative probability into count
units (misleading). Two aligned one-axis panels preserve the requested overlay reading
without inventing a second scale.

## D-15 — Data snapshot is global and versioned, not a live feed

**Decision:** v1 ships a frozen data snapshot (`2026.11.1`). Market prices, HICP and
reference projects are not fetched live by the app. Every run carries the data version;
the cache key includes it.

**Why:** Live market feeds would change historical results without a version marker and
break the reproducibility requirement. A new snapshot increments the version and the
changelog.

## D-16 — The frontend type contract is a frozen mirror of the API schema

**Decision:** The rich `POST /api/run` response is defined once in
`web/src/api/types.ts` and mirrored by the typed engine output. FastAPI's OpenAPI
schema freezes the endpoints, request model and component schemas; the response
payload is documented in `docs/api-contract.md` and verified by API contract tests and
Playwright/E2E flows. Types are not auto-generated from a thin generic response schema.

**Why:** Modelling every nested response component as a FastAPI `response_model` would
duplicate a large, presentation-specific document and couple chart payloads to server
serialisation classes without changing any number. The frozen TS mirror plus contract
tests gives stricter practical checks while keeping the engine the only source of truth.

## D-17 — Methods content is maintained with the engine specification

**Decision:** `engine/methods.py` is the machine-readable v1 equation and assumption
registry exposed at `GET /api/methods`. The Methods screen renders rich typeset
equations from the same model specification; its equation identities and assumptions are
reviewed alongside engine changes. The screen also displays the engine/data versions and
actual correlation/seed values from the API.

**Why:** HTML/CSS equations need layout structure that a plain-text specification cannot
carry, while the engine needs a machine-readable registry. Keeping the registry and the
rendered spec as separate artefacts with the same source document would be worse; this
is a deliberate presentation-layer split, documented rather than hidden.

## D-18 — Print summary is A4 landscape

**Decision:** The one-page PDF summary uses A4 landscape (`@page size: A4 landscape`,
5 mm margins).

**Why:** It lets the KPI table, two distributions, cumulative-cash chart and four
break-even rows fit legibly on one page without dropping required content.

## D-19 — Newcomer cost/schedule adjustment is embedded in the reference class

**Decision:** v1 does not expose a separate newcomer multiplier control. The large-LWR
cost and duration distributions are fitted to completed first-of-a-kind and export
projects (including Vogtle, Flamanville and Olkiluoto), the technology warning tells users
to plan an Italian FOAK in the upper part of the distribution, and the explicit
`Siting cost multiplier` is the only multiplicative adjustment in the rail.

**Why:** Applying an additional ad-hoc multiplier on top of a fit that already contains
the named FOAK overruns would double-count the same evidence. Newcomer risk is therefore
visible in the distribution tail and warning, not buried in a second parameter. A
separate first-in-decades adjustment can be added in v2 if a new data split supports it.

## D-20 — Carbon price is scenario context, not a separate NPV revenue line

**Decision:** The price-scenario files carry a carbon-price path and the alternative
comparator carries emission factors, but v1 does not add a separate carbon revenue or cost
line to nuclear NPV. Abatement cost uses the emission-factor difference.

**Why:** The nuclear case emits little direct CO2 and is not a large carbon-market seller;
adding a carbon revenue line would require assumptions about auctioning, free allocation
and contract design outside the scope. The data is retained for transparency and future
scenario work.
