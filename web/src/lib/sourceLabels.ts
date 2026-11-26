import type { Locale } from '../api/types';

const IT: Record<string, string> = {
  capacity_mwe: 'Capacità per unità',
  units: 'Numero di unità',
  lifetime_years: 'Vita operativa',
  overnight_cost_eur_kw: 'Costo overnight',
  development_cost_eur_kw: 'Costo di sviluppo',
  build_time_years: 'Durata di costruzione',
  licensing_time_years: 'Tempo di autorizzazione e sviluppo',
  capacity_factor: 'Fattore di carico a regime',
  ramp_years: 'Anni di ramp-up',
  ramp_start_fraction: 'Capacità all’avvio del ramp-up',
  fixed_om_eur_kw_yr: 'O&M fissi',
  variable_om_eur_mwh: 'O&M variabili',
  fuel_eur_mwh: 'Costo del combustibile',
  decommissioning_eur_kw: 'Smantellamento e rifiuti',
  debt_share: 'Quota di debito',
  cost_debt: 'Costo del debito',
  cost_equity: 'Costo del capitale proprio',
  discount_rate: 'Tasso di sconto (WACC)',
  target_price_eur_mwh: 'Prezzo obiettivo',
  capture_rate: 'Tasso di cattura',
  capacity_value_eur_kw_yr: 'Valore della capacità',
  siting_cost_multiplier: 'Moltiplicatore di sito',
  spend_profile: 'Profilo di spesa di costruzione',
  'Development spend': 'Spesa di sviluppo',
  'Fuel cost': 'Costo del combustibile',
  'Debt share': 'Quota di debito',
  'Licensing and development time': 'Tempo di autorizzazione e sviluppo',
  'Capacity-factor ramp-up': 'Ramp-up del fattore di capacità',
  'Baseload capture rate': 'Tasso di cattura baseload',
  'Overnight cost': 'Costo overnight',
  'Siting cost multiplier': 'Moltiplicatore di sito',
  technology: 'Tecnologia',
  financing: 'Finanziamento',
  price_scenario: 'Scenario prezzi',
  backtest: 'Back-test',
};

const EN: Record<string, string> = {
  capacity_mwe: 'Capacity per unit',
  units: 'Number of units',
  lifetime_years: 'Operating lifetime',
  overnight_cost_eur_kw: 'Overnight cost',
  development_cost_eur_kw: 'Development cost',
  build_time_years: 'Construction time',
  licensing_time_years: 'Licensing and development time',
  capacity_factor: 'Steady-state capacity factor',
  ramp_years: 'Ramp-up years',
  ramp_start_fraction: 'Capacity at ramp-up start',
  fixed_om_eur_kw_yr: 'Fixed O&M',
  variable_om_eur_mwh: 'Variable O&M',
  fuel_eur_mwh: 'Fuel cost',
  decommissioning_eur_kw: 'Decommissioning and waste',
  debt_share: 'Debt share',
  cost_debt: 'Cost of debt',
  cost_equity: 'Cost of equity',
  discount_rate: 'Discount rate (WACC)',
  target_price_eur_mwh: 'Target price',
  capture_rate: 'Capture rate',
  capacity_value_eur_kw_yr: 'Capacity value',
  siting_cost_multiplier: 'Siting cost multiplier',
  spend_profile: 'Construction spend profile',
  'Development spend': 'Development spend',
  'Fuel cost': 'Fuel cost',
  'Debt share': 'Debt share',
  'Licensing and development time': 'Licensing and development time',
  'Capacity-factor ramp-up': 'Capacity-factor ramp-up',
  'Baseload capture rate': 'Baseload capture rate',
  'Overnight cost': 'Overnight cost',
  'Siting cost multiplier': 'Siting cost multiplier',
  technology: 'Technology',
  financing: 'Financing',
  price_scenario: 'Price scenario',
  backtest: 'Back-test',
};

export function sourceFieldLabel(key: string, locale: Locale): string {
  const map = locale === 'it' ? IT : EN;
  if (map[key]) return map[key];
  // Composite API strings look like "LWR SMR — ramp_start_fraction".
  let friendly = key;
  for (const field of Object.keys(map).sort((a, b) => b.length - a.length)) {
    if (friendly.includes(field)) {
      friendly = friendly.split(field).join(map[field]);
    }
  }
  if (friendly !== key) return friendly.replace(/_/g, ' ');
  const fallback = key.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return fallback.charAt(0).toUpperCase() + fallback.slice(1);
}
