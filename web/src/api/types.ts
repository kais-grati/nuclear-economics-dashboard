/**
 * Frozen API contract (v1). The backend must match these shapes; the OpenAPI schema
 * is checked against this contract in CI.
 */

export type Tag = 'M' | 'R' | 'A';
export type DataStatus = 'sourced' | 'placeholder';
export type Locale = 'it' | 'en';
export type LocalizedText = { en: string; it: string };
export type WarningSeverity = 'info' | 'warning' | 'critical';

export type Warning = {
  code: string;
  severity: WarningSeverity;
  message: LocalizedText;
};

export type DistributionSummary = {
  kind: 'fixed' | 'lognormal' | 'normal' | 'triangular' | 'beta';
  p10: number | null;
  p50: number | null;
  p90: number | null;
  sigma_log?: number | null;
};

export type InputSpec = {
  key: string;
  group: 'project' | 'cost' | 'schedule' | 'operations' | 'financing' | 'market' | 'site';
  label: LocalizedText;
  unit: string;
  value: number;
  default_value: number;
  min: number;
  max: number;
  step: number;
  tag: Tag;
  status: DataStatus;
  source: string;
  source_date: string;
  url: string | null;
  notes: string | null;
  sample_size: number | null;
  distribution: DistributionSummary | null;
  is_override: boolean;
  display: 'number' | 'percent' | 'integer';
};

export type PresetSummary = {
  id: string;
  name: LocalizedText;
  short_name: LocalizedText;
  description: LocalizedText;
  capacity_mwe: number;
  reference_sample_size: number;
  reference_class: LocalizedText;
};

export type FinancingSummary = {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
  wacc: number;
  debt_share: number;
  cost_debt: number;
  cost_equity: number;
  tag: Tag;
  source: string;
  source_date: string;
  url: string | null;
};

export type PricePoint = { year: number; price_eur_mwh: number };

export type PriceScenarioSummary = {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
  capture_rate: number;
  capacity_value_eur_kw_yr: number;
  prices: PricePoint[];
};

export type SiteSummary = {
  site_id: string;
  name: string;
  region: string;
  seismic_score: number;
  cooling_score: number;
  grid_score: number;
  population_score: number;
  source: string;
  source_date: string;
  url: string | null;
};

export type DefaultsResponse = {
  data_version: string;
  engine_version: string;
  released: string;
  price_year: number;
  currency: string;
  presets: PresetSummary[];
  preset: PresetSummary;
  financings: FinancingSummary[];
  price_scenarios: PriceScenarioSummary[];
  sites: SiteSummary[];
  inputs: InputSpec[];
  simulation: {
    seed: number;
    default_samples: number;
    fast_samples: number;
    high_precision_samples: number;
    default_target_price_eur_mwh: number;
    rho_cost_build: number;
    rho_licensing_build: number;
    rho_cost_licensing: number;
  };
  alternative: {
    label: LocalizedText;
    lcoe_eur_mwh: number;
    firming_adder_eur_mwh: number;
    emission_factor_t_per_mwh: number;
    nuclear_emission_factor_t_per_mwh: number;
    note: LocalizedText;
  };
};

export type Case = {
  preset: string;
  financing: string;
  price_scenario: string;
  target_price_eur_mwh?: number | null;
};

export type RunRequest = {
  case: Case;
  overrides: Record<string, number>;
  seed: number;
  n_samples: number;
  include_sensitivity: boolean;
  include_heatmaps: boolean;
};

export type Kpi = {
  median: number | null;
  mean: number | null;
  p10: number | null;
  p50: number | null;
  p90: number | null;
  unit: string;
  undefined_share?: number;
};

export type AbatementCostKpi = Kpi & {
  reference_label: LocalizedText;
  reference_lcoe_eur_mwh: number;
  emission_difference_t_per_mwh: number;
};

export type RunKpis = {
  lcoe: Kpi;
  npv: Kpi;
  irr: Kpi;
  peak_funding: Kpi;
  p_npv_negative: number;
  abatement_cost: AbatementCostKpi;
};

export type DistributionPayload = {
  unit: string;
  bins: number[];
  counts: number[];
  cdf: number[];
  markers: { p10: number; p50: number; p90: number };
  zero_line: number | null;
  target_line: number | null;
};

export type CashflowSeries = {
  key: 'revenue' | 'opex' | 'capex' | 'net' | 'cumulative';
  label: LocalizedText;
  values: number[];
};

export type CashflowPayload = {
  x_unit: 'year';
  y_unit: string;
  years: number[];
  series: CashflowSeries[];
  phases: {
    key: 'licensing' | 'construction' | 'operation' | 'decommissioning';
    label: LocalizedText;
    start_year: number;
    end_year: number;
  }[];
};

export type TornadoItem = {
  key: string;
  label: LocalizedText;
  low: number;
  high: number;
  base: number;
  impact: number;
  tag: Tag;
  unit: string;
  p10_value: number;
  p90_value: number;
};

export type SobolItem = {
  key: string;
  label: LocalizedText;
  first_order: number;
  total_order: number;
  tag: Tag;
};

export type TagShare = { tag: Tag; share: number };

export type BreakevenItem = {
  driver: string;
  label: LocalizedText;
  value: number | null;
  unit: string;
  percentile: number | null;
  status: 'solved' | 'not_solvable' | 'not_applicable';
  note: LocalizedText | null;
};

export type HeatmapPayload = {
  key: string;
  title: LocalizedText;
  x_key: string;
  y_key: string;
  x_label: LocalizedText;
  y_label: LocalizedText;
  x_unit: string;
  y_unit: string;
  z_unit: string;
  x: number[];
  y: number[];
  z: number[][];
  contours: { level: number; paths: number[][][] }[];
  current: { x: number; y: number };
  diverging: boolean;
};

export type ComparisonItem = {
  key: string;
  label: LocalizedText;
  lcoe_eur_mwh: number;
  npv_eur_m: number;
  irr: number | null;
  peak_funding_eur_m: number;
  wacc: number;
  tag: Tag;
  detail: LocalizedText | null;
};

export type AlternativeComparison = {
  nuclear: ComparisonItem;
  alternative: ComparisonItem;
  firming_adder_eur_mwh: number;
  emissions_avoided_t_per_mwh: number;
  abatement_cost_eur_t: number | null;
  note: LocalizedText;
};

export type ComparisonsPayload = {
  financing: ComparisonItem[];
  technology: ComparisonItem[];
  alternative: AlternativeComparison;
};

export type ResolvedCase = {
  preset: string;
  preset_name: LocalizedText;
  financing: string;
  financing_name: LocalizedText;
  price_scenario: string;
  price_scenario_name: LocalizedText;
  discount_rate: number;
  capacity_mwe: number;
  units: number;
  lifetime_years: number;
  overnight_cost_eur_kw: number;
  build_time_years: number;
  licensing_time_years: number;
  capacity_factor: number;
  target_price_eur_mwh: number;
  inputs: InputSpec[];
};

export type Provenance = {
  engine_version: string;
  data_version: string;
  seed: number;
  n_samples: number;
  computed_at: string;
  duration_ms: number;
  price_year: number;
};

export type RunResponse = {
  meta: Provenance;
  case: Case;
  resolved: ResolvedCase;
  kpis: RunKpis;
  distributions: {
    lcoe: DistributionPayload;
    npv: DistributionPayload;
  };
  cashflow: CashflowPayload;
  tornado: TornadoItem[];
  sobol: SobolItem[];
  variance_by_tag: TagShare[];
  breakevens: BreakevenItem[];
  heatmaps: Record<string, HeatmapPayload>;
  comparisons: ComparisonsPayload;
  warnings: Warning[];
};

export type SourceRecord = {
  id: string;
  title: string;
  publisher: string;
  url: string | null;
  date: string;
  used_by: string[];
  tags: Tag[];
};

export type SourcesResponse = {
  data_version: string;
  sources: SourceRecord[];
};

export type BacktestProject = {
  project_id: string;
  name: string;
  country: string;
  reactor_type: string;
  quality_flag: string;
  actual_cost_eur_kw: number;
  predicted_cost_p50: number;
  cost_percentile: number;
  actual_duration_years: number;
  predicted_duration_p50: number;
  duration_percentile: number;
  in_tail: boolean;
};

export type BacktestResponse = {
  generated_at: string;
  data_version: string;
  methodology: LocalizedText;
  class_summary: {
    key: string;
    label: LocalizedText;
    n_projects: number;
    cost_median_eur_kw: number;
    cost_sigma_log: number;
    duration_median_years: number;
    duration_sigma_log: number;
    small_sample: boolean;
  }[];
  projects: BacktestProject[];
  targets: {
    share_inside_p10_p90: number;
    target: number;
    tail_expectations_met: boolean;
    narrative: LocalizedText;
  };
};

export type ExportPackage = {
  generated_at: string;
  case: Case;
  kpis: RunKpis;
  breakevens: BreakevenItem[];
  warnings: Warning[];
  provenance: Provenance;
};

export type ApiError = {
  detail: string | { code: string; message: string; fields?: Record<string, string> };
};
