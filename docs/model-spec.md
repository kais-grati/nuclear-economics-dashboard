# Model specification — v1.0

This document describes the exact model implemented in `/engine`. The engine is the
single source of truth; the API, interface and exports present its numbers without
additional calculation.

> **Assumes unrestricted authorization and political stability. Results are conditional
> screening estimates, not forecasts.**

## 1. Case and time convention

A case selects one technology preset, one financing preset and one wholesale-price
scenario. All money is real 2026 EUR and all rates are real.

- Calendar price paths run from 2026 to 2060 and are held flat after the last point.
- Project phases are licensing/development, construction, operation and
  decommissioning (represented by a provision during operation; v1 does not model a
  terminal decommissioning cash call).
- Annual cash flows are assembled from monthly-compounded discount factors. The monthly
  rate is `r_m = (1+r)^(1/12) - 1`. Annual operating flows use 12 equal monthly
  instalments discounted mid-month; construction and licensing expenditure use the
  monthly-compounded factor at the middle of each phase window. The annual bucketing is
  a performance decision recorded in `docs/decisions.md`; it keeps 10,000 correlated
  paths comfortably interactive.
- The discount rate is the real WACC:
  `r = w_d r_d (1 - τ) + w_e r_e`.
  In v1 `τ = 0`; the field remains for v2.

## 2. Capital, energy and costs

For total net capacity `P_MW` and overnight cost `C` (EUR 2026/kW):

`K = C × P_MW × 1000 × siting_multiplier`.

Capital is allocated over construction using the preset S-curve profile, normalised to
the sampled construction duration. Licensing and development expenditure `D` is a
separate input spread evenly over `T_lic`.

Energy in operating year `y` uses a ramp from `CF_start` to the steady-state capacity
factor:

`CF_y = CF_start + (CF_ss - CF_start) × min(1, (y+1) / ramp_years)`

`E_y = P_MW × 8760 × CF_y`.

Operations cost is:

`M_y + F_y = O&M_fixed × P_MW×1000 + (O&M_var + fuel) × E_y`.

The decommissioning and waste provision is a level sinking-fund payment over the
operating life that accumulates to the decommissioning cost:

`W_y = W_total × r / ((1+r)^n - 1)` (or `W_total/n` when `r = 0`).

## 3. LCOE

All costs include capital, development, O&M, fuel and the decommissioning provision:

```
LCOE = Σ_t (K_t + D_t + M_t + F_t + W_t)(1+r)^(-t)
       ──────────────────────────────────────────────
                 Σ_t E_t (1+r)^(-t)
```

Because `K_t` is linear in `C`, for fixed `T_build`, `T_lic`, `r` and `CF`:

`LCOE = a + b × C`.

The engine exposes `a` and `b`. The exact break-even overnight cost for target price
`P_tgt` is `C* = (P_tgt - a) / b`; no root-finding is used. The percentile of `C*` in
the preset lognormal reference class is
`q_C = Φ((ln C* - μ_C) / σ_C)`.

## 4. NPV, IRR and peak funding

Revenue is energy × baseload capture rate × wholesale price, plus optional capacity
value:

`R_y = E_y × κ × p_y + V_cap × P_MW×1000`.

```
NPV = Σ_t [R_t - M_t - F_t - W_t - K_t - D_t](1+r)^(-t)
```

IRR solves `NPV(irr) = 0` on annual net cash-flow buckets using vectorised bisection.
If no sign change exists over the admissible rate range, the result is undefined and
excluded from the reported median; the share of undefined runs is reported.

Peak funding is `max(0, -min_t Σ_{s≤t} NCF_s)`: the maximum cumulative net project
outflow. It is undiscounted and excludes financing receipts.

## 5. Uncertainty

Eight technology inputs are uncertain: overnight cost, construction time, licensing
time, capacity factor, fixed O&M, variable O&M, fuel cost and decommissioning. The
sampler uses scrambled Sobol points with a fixed seed:

- cost and build time are lognormal marginals; licensing time uses a triangular
  distribution in the release data. The three inputs are correlated through a Gaussian
  copula: latent standard normals are correlated with a Cholesky factor and then mapped
  through each marginal's quantile function. For lognormal marginals this is exactly the
  correlated-lognormal construction; the copula extension lets licensing duration remain
  triangular without forcing an arbitrary lognormal shape;
- capacity factor, O&M, fuel and decommissioning use the distributions supplied by the
  data layer (lognormal, triangular and beta are supported); each is parameterised by a
  median/mean and dispersion;
- each sampled value respects its declared bounds. Release correlations are
  ρ(cost, build) = 0.45, ρ(licensing, build) = 0.30 and ρ(cost, licensing) = 0.20;
  the values and their provenance live in `data/parameters.yaml`.

Default run: 10,000 paths. Fast mode: 5,000. High precision: 50,000. The API returns
the seed and sample count. Price scenario is a discrete selector; a full simulation is
run for the selected scenario.

## 6. Sensitivity

- **Tornado:** each uncertain input at its own P10 and P90, others at medians; output is
  NPV, sorted by absolute impact.
- **Sobol:** independent Saltelli design (`N` base samples from the data settings),
  first-order and total-order indices for NPV. Correlated sampling is used for the
  headline distribution; Sobol indices on an independent design are therefore an
  approximation and are labelled as such.
- **Variance by tag:** Sobol total-order indices aggregated by the M / R / A confidence
  tag of the input and normalised to shares. If the A share exceeds 50%, the result is
  flagged “Low data confidence”.
- **Heatmaps:** NPV and LCOE surfaces over WACC × construction time and overnight cost ×
  WACC. NPV maps use a diverging scale centred on zero and a zero contour. The current
  case is marked.

## 7. Break-evens

| Driver | Method | Percentile |
|---|---|---|
| Overnight cost | Exact linear identity | Lognormal CDF of the preset |
| Construction time | Brent root with other drivers at medians | Lognormal CDF |
| WACC | Brent root on `[0.05%, 50%]` | Not applicable (discrete financing preset) |
| Capacity factor | Brent root on `[20%, 98.5%]` | Beta CDF |

If a target cannot be reached within the admissible range, the result is reported as
not solvable rather than extrapolated.

## 8. Comparisons and abatement

- **Merchant vs supported:** same technology, market and overrides; only financing
  parameters and WACC change.
- **Technology vs technology:** same financing and market assumptions, each preset's
  own reference defaults. The comparison is labelled accordingly.
- **Nuclear vs alternative:** a simplified parameterised LCOE plus a firming adder;
  explicitly not a dispatch or portfolio model.

Abatement cost:

`AC = (LCOE_nuclear - (LCOE_alternative + firming_adder)) / (EF_alternative - EF_nuclear)`.

The emission factors are in tCO2/MWh and the result is EUR 2026/tCO2.

## 9. Back-test

For every fit-eligible project, the lognormal cost and duration parameters are refitted
without it; the actual is scored in the resulting P10–P90 range. Class C,
total-with-IDC and under-construction rows are excluded from the fits. Results are
published unedited at `backtest/results.json` and surfaced in Credibility.

## 10. Reserved v2 hooks

- Cancellation hazard `λ` (default 0) will multiply post-decision cash flows by
  `exp(-λ t)`.
- Tax modelling, regulatory-design risk, grid dispatch and site-specific engineering
  remain outside v1.
- No ML model is trained or used.

## 11. Scope boundary

This model is a screening instrument. It does not forecast, does not establish
feasibility, and does not represent an investment recommendation. The headline output
of every run is a conditional range, not a single number.
