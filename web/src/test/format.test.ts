import { describe, expect, it } from 'vitest';
import {
  formatKpi,
  formatMetricValue,
  formatPercent,
  formatUnit,
  formatYear,
  parseLocalizedNumber,
} from '../lib/format';

describe('unit normalisation', () => {
  it('normalises API underscore units and price years', () => {
    expect(formatUnit('EUR_2026/MWh', 2026)).toBe('EUR 2026/MWh');
    expect(formatUnit('EUR_2026_million', 2026)).toBe('EUR 2026 m');
    expect(formatUnit('EUR_2026/kW', 2026)).toBe('EUR 2026/kW');
    expect(formatUnit('EUR_2026/t', 2026)).toBe('EUR 2026/t');
    expect(formatUnit('EUR/kW', 2026)).toBe('EUR 2026/kW');
    expect(formatUnit('EUR_million', 2026)).toBe('EUR 2026 m');
  });

  it('maps MW capacity units to MWe without touching unrelated units', () => {
    expect(formatUnit('MW', 2026)).toBe('MWe');
    expect(formatUnit('MWh', 2026)).toBe('MWh');
    expect(formatUnit('EUR_2026/kW-yr', 2026)).toBe('EUR 2026/kW-yr');
  });

  it('renders fraction units as percentage values', () => {
    const irr = formatMetricValue(0.0544, 'fraction', 'it');
    expect(irr).toEqual({ value: '5,44', unit: '%', unavailable: false });
    expect(formatMetricValue(0.6525, 'fraction', 'it').value).toBe('65,3');
    expect(formatMetricValue(1.2, 'share', 'it').unit).toBe('share');
    expect(formatMetricValue(1.2, 'share', 'it').value).toBe('1,2');
  });
});

describe('KPI formatting', () => {
  it('formats a fraction-valued KPI range as percentages', () => {
    const formatted = formatKpi(
      {
        median: 0.0544,
        mean: 0.052,
        p10: 0.022,
        p50: 0.0544,
        p90: 0.102,
        unit: 'fraction',
      },
      'it',
      2026,
    );
    expect(formatted.main.value).toBe('5,44');
    expect(formatted.unit).toBe('%');
    expect(formatted.p10).toBe('2,2%');
    expect(formatted.p90).toBe('10,2%');
  });

  it('formats a fraction probability and million units', () => {
    const probability = formatKpi(
      { median: 0.6525, mean: null, p10: null, p50: 0.6525, p90: null, unit: 'fraction' },
      'it',
    );
    expect(probability.main.value).toBe('65,3');
    expect(probability.unit).toBe('%');
    const npv = formatMetricValue(-919.87, 'EUR_2026_million', 'it', 2026);
    expect(npv.value).toBe('−920');
    expect(npv.unit).toBe('EUR 2026 m');
  });
});

describe('locale formatting', () => {
  it('uses Italian decimal and grouping conventions', () => {
    expect(formatPercent(0.6525, 'it')).toBe('65,3%');
    expect(parseLocalizedNumber('1.234,5')).toBe(1234.5);
    expect(parseLocalizedNumber('6,5')).toBe(6.5);
    expect(parseLocalizedNumber('6.5')).toBe(6.5);
    expect(parseLocalizedNumber('non un numero')).toBeNull();
  });

  it('rounds phase years without thousands separators', () => {
    expect(formatYear(2031.2613872124741, 'it')).toBe('2031');
    expect(formatYear(2043.8853872124741, 'it')).toBe('2044');
    expect(formatYear(2000.2, 'en')).toBe('2000');
  });
});
