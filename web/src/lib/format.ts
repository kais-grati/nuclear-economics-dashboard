import type { InputSpec, Kpi, Locale, LocalizedText } from '../api/types';

export const intlTag = (locale: Locale): string => (locale === 'it' ? 'it-IT' : 'en-GB');

export function getLocalized(text: LocalizedText | null | undefined, locale: Locale): string {
  if (!text) return '';
  return locale === 'it' ? text.it : text.en;
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

const EM_DASH = '—';

export type NumberFormatOptions = {
  maximumSignificantDigits?: number;
  maximumFractionDigits?: number;
  minimumFractionDigits?: number;
  compact?: boolean;
  style?: 'decimal' | 'percent';
};

export function formatNumber(
  value: number | null | undefined,
  locale: Locale,
  options: NumberFormatOptions = {},
): string {
  if (!isFiniteNumber(value)) return EM_DASH;
  const {
    maximumSignificantDigits = 3,
    maximumFractionDigits,
    minimumFractionDigits,
    compact = false,
    style = 'decimal',
  } = options;
  const intlOptions: Intl.NumberFormatOptions = {
    style,
    notation: compact ? 'compact' : 'standard',
    compactDisplay: 'short',
    maximumSignificantDigits,
  };
  if (style === 'percent') {
    delete intlOptions.maximumSignificantDigits;
    intlOptions.maximumFractionDigits = maximumFractionDigits ?? 1;
  } else {
    if (maximumFractionDigits !== undefined) intlOptions.maximumFractionDigits = maximumFractionDigits;
    if (minimumFractionDigits !== undefined) intlOptions.minimumFractionDigits = minimumFractionDigits;
  }
  try {
    return new Intl.NumberFormat(intlTag(locale), intlOptions).format(value).replace(/^-/, '−');
  } catch {
    return String(value);
  }
}

export function formatYear(value: number | null | undefined, locale: Locale): string {
  if (!isFiniteNumber(value)) return EM_DASH;
  return new Intl.NumberFormat(intlTag(locale), {
    useGrouping: false,
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

export function formatInteger(value: number | null | undefined, locale: Locale): string {
  if (!isFiniteNumber(value)) return EM_DASH;
  return new Intl.NumberFormat(intlTag(locale), { maximumFractionDigits: 0 }).format(value);
}

export function formatPercent(
  value: number | null | undefined,
  locale: Locale,
  options: { digits?: number; signed?: boolean } = {},
): string {
  if (!isFiniteNumber(value)) return EM_DASH;
  const { digits = 1, signed = false } = options;
  const formatter = new Intl.NumberFormat(intlTag(locale), {
    style: 'percent',
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
    signDisplay: signed ? 'exceptZero' : 'auto',
  });
  return formatter.format(value).replace(/^-/, '−');
}

/**
 * The frozen contract does not state whether bare IRR/WACC/probability fields are
 * fractions or already percentages. Values in the closed interval [-1.5, 1.5] are
 * treated as fractions; larger magnitudes are treated as percentage points.
 */
export function formatPercentAuto(
  value: number | null | undefined,
  locale: Locale,
  options: { digits?: number } = {},
): string {
  if (!isFiniteNumber(value)) return EM_DASH;
  const { digits = 2 } = options;
  const fraction = Math.abs(value) <= 1.5 ? value : value / 100;
  return formatPercent(fraction, locale, { digits });
}

export function formatPercentile(value: number | null | undefined, locale: Locale): string | null {
  if (!isFiniteNumber(value)) return null;
  const percentile = Math.abs(value) <= 1.5 ? value * 100 : value;
  return `P${formatInteger(Math.round(percentile), locale)}`;
}

export const EM_DASH_VALUE = EM_DASH;

/** Normalises API unit spellings such as EUR_2026_million into display units. */
export function normalizeUnit(unit: string | null | undefined): string {
  let raw = (unit ?? '').trim();
  if (!raw) return '';
  raw = raw.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  raw = raw
    .replace(/\bmillion\b/gi, 'm')
    .replace(/\bbillion\b/gi, 'bn')
    .replace(/\bthousand\b/gi, 'k');
  if (/^mw$/i.test(raw)) return 'MWe';
  return raw;
}

export function isFractionUnit(unit: string | null | undefined): boolean {
  return normalizeUnit(unit).toLowerCase() === 'fraction';
}

/** Adds the price year to monetary unit strings, e.g. EUR/MWh -> EUR 2026/MWh. */
export function formatUnit(
  unit: string | null | undefined,
  priceYear?: number | null,
  currency = 'EUR',
): string {
  const raw = normalizeUnit(unit);
  if (!raw) return '';
  if (raw.toLowerCase() === 'fraction') return '%';
  if (!priceYear) return raw;
  if (!/\bEUR\b|€/.test(raw)) return raw;
  if (new RegExp(`\\b${priceYear}\\b`).test(raw)) return raw;
  return raw.replace(/\bEUR\b/, `${currency} ${priceYear}`).replace(/€/g, `${currency} ${priceYear}`);
}

export type MetricDisplay = {
  value: string;
  unit: string;
  unavailable: boolean;
};

/**
 * Formats an API value. Uncertain outputs are rounded to at most three
 * significant figures; large bare currency amounts use locale compact notation.
 */
export function formatMetricValue(
  value: number | null | undefined,
  unit: string | null | undefined,
  locale: Locale,
  priceYear?: number | null,
  currency = 'EUR',
): MetricDisplay {
  const displayUnit = formatUnit(unit, priceYear, currency);
  if (!isFiniteNumber(value)) {
    return { value: EM_DASH, unit: displayUnit, unavailable: true };
  }
  if (isFractionUnit(unit)) {
    return {
      value: formatNumber(value * 100, locale, { maximumSignificantDigits: 3 }),
      unit: '%',
      unavailable: false,
    };
  }
  const isBareCurrency = /^EUR$/.test(normalizeUnit(unit));
  const compact = isBareCurrency && Math.abs(value) >= 1_000_000;
  return {
    value: formatNumber(value, locale, { maximumSignificantDigits: 3, compact }),
    unit: displayUnit,
    unavailable: false,
  };
}

export function formatKpi(kpi: Kpi, locale: Locale, priceYear?: number | null, currency = 'EUR') {
  const median = isFiniteNumber(kpi.median) ? kpi.median : kpi.p50;
  const main = formatMetricValue(median, kpi.unit, locale, priceYear, currency);
  const fraction = isFractionUnit(kpi.unit);
  const p10 = formatMetricValue(kpi.p10, kpi.unit, locale, priceYear, currency);
  const p90 = formatMetricValue(kpi.p90, kpi.unit, locale, priceYear, currency);
  const hasRange = !p10.unavailable && !p90.unavailable;
  return {
    median,
    main,
    p10: fraction && hasRange ? `${p10.value}%` : p10.value,
    p90: fraction && hasRange ? `${p90.value}%` : p90.value,
    unit: main.unit,
    hasRange,
  };
}

/** Formats chart axis ticks. Keeps full values under 10,000; compact above. */
export function formatAxisTick(value: number, locale: Locale, _priceYear?: number | null): string {
  if (!isFiniteNumber(value)) return '';
  const compact = Math.abs(value) >= 10_000;
  return formatNumber(value, locale, { maximumSignificantDigits: 3, compact });
}

export function formatDate(
  iso: string | null | undefined,
  locale: Locale,
  options: { withTime?: boolean } = {},
): string {
  if (!iso) return EM_DASH;
  let date: Date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    date = new Date(`${iso}T12:00:00`);
  } else {
    date = new Date(iso);
  }
  if (Number.isNaN(date.getTime())) return iso;
  const formatter = new Intl.DateTimeFormat(intlTag(locale), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(options.withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
  return formatter.format(date);
}

export function inputStep(input: Pick<InputSpec, 'display' | 'step'>): number {
  if (input.display === 'percent') return input.step * 100;
  if (input.display === 'integer') return Math.max(1, Math.round(input.step));
  return input.step;
}

export function inputDisplayValue(input: Pick<InputSpec, 'display'>, raw: number): number {
  if (input.display === 'percent') return raw * 100;
  if (input.display === 'integer') return Math.round(raw);
  return raw;
}

export function inputRawValue(input: Pick<InputSpec, 'display'>, display: number): number {
  if (input.display === 'percent') return display / 100;
  if (input.display === 'integer') return Math.round(display);
  return display;
}

export function inputDecimals(input: Pick<InputSpec, 'display' | 'step'>): number {
  const step = inputStep(input);
  if (!isFiniteNumber(step) || step <= 0) return 2;
  if (step >= 1) return 0;
  const text = String(step);
  if (text.includes('e-')) return Math.min(6, Number(text.split('e-')[1]));
  const decimals = text.split('.')[1]?.length ?? 0;
  return Math.min(6, decimals);
}

export function formatInputDisplay(
  input: Pick<InputSpec, 'display' | 'step'>,
  raw: number,
  locale: Locale,
): string {
  if (!isFiniteNumber(raw)) return '';
  const value = inputDisplayValue(input, raw);
  const decimals = inputDecimals(input);
  const formatter = new Intl.NumberFormat(intlTag(locale), {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
    useGrouping: false,
  });
  return formatter.format(value);
}

/** Accepts both Italian and English decimal/grouping input conventions. */
export function parseLocalizedNumber(text: string): number | null {
  if (typeof text !== 'string') return null;
  let cleaned = text.trim().replace(/ /g, '').replace(/\s+/g, '').replace(/_/g, '');
  if (!cleaned) return null;
  cleaned = cleaned.replace(/[−–]/g, '-');
  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    if (lastComma > lastDot) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (lastComma >= 0) {
    cleaned = cleaned.replace(/,/g, '.');
  }
  if (!/^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

export function clamp(value: number, min: number, max: number): number {
  if (!isFiniteNumber(min) || !isFiniteNumber(max)) return value;
  return Math.min(max, Math.max(min, value));
}

export function almostEqual(a: number, b: number, step = 0.000001): boolean {
  if (!isFiniteNumber(a) || !isFiniteNumber(b)) return false;
  const tolerance = Math.max(Math.abs(step) * 0.01, 1e-9);
  return Math.abs(a - b) <= tolerance;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function truncate(text: string, length: number): string {
  if (text.length <= length) return text;
  return `${text.slice(0, Math.max(0, length - 1))}…`;
}

export function relationPhrase(value: number, reference: number): 'above' | 'below' | 'equal' {
  const tolerance = Math.max(Math.abs(reference) * 0.005, 1e-9);
  if (value > reference + tolerance) return 'above';
  if (value < reference - tolerance) return 'below';
  return 'equal';
}

export function formatSignedPercent(value: number | null | undefined, locale: Locale): string {
  if (!isFiniteNumber(value)) return EM_DASH;
  const formatter = new Intl.NumberFormat(intlTag(locale), {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  });
  return formatter.format(value).replace(/^-/, '−');
}

/** Short unit label for chart subtitles, retaining API units and price year. */
export function chartUnit(unit: string | null | undefined, priceYear?: number | null, currency = 'EUR'): string {
  return formatUnit(unit, priceYear, currency) || unit || '';
}
