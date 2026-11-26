import { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { CashflowPayload, CashflowSeries } from '../../api/types';
import { useCaseStore } from '../../stores/useCaseStore';
import {
  buildAnnualCashflowOption,
  buildCumulativeCashflowOption,
  type CashflowLabels,
} from '../../lib/chartOptions';
import {
  formatMetricValue,
  formatUnit,
  formatYear,
  getLocalized,
  isFiniteNumber,
} from '../../lib/format';
import { toCsv } from '../../lib/export';
import type { EChartsInstance } from '../../lib/echarts';
import { EChart } from '../EChart';
import { ChartCard } from '../ChartCard';
import type { TableSpec } from '../DataTable';

function seriesLabel(series: CashflowSeries | undefined, locale: 'it' | 'en'): string {
  if (!series) return '';
  return series.label?.[locale] || series.key;
}

function useUnit(payload: CashflowPayload): string {
  const defaults = useCaseStore((state) => state.defaults);
  const result = useCaseStore((state) => state.result);
  const priceYear = result?.meta.price_year ?? defaults?.price_year ?? null;
  const currency = defaults?.currency ?? 'EUR';
  return formatUnit(payload.y_unit, priceYear, currency);
}

export function PhaseStrip({ payload }: { payload: CashflowPayload }) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  if (payload.phases.length === 0) {
    return <p className="text-xs text-muted">{t('overview.noPhases')}</p>;
  }
  const summary = payload.phases
    .map(
      (phase) =>
        `${getLocalized(phase.label, locale)} ${formatYear(phase.start_year, locale)}–${formatYear(phase.end_year, locale)}`,
    )
    .join('; ');
  return (
    <section aria-labelledby="phase-strip-title" className="hairline-card px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="phase-strip-title" className="text-sm font-semibold text-ink">
          {t('overview.phases')}
        </h3>
        <p className="text-xs text-muted">{t('overview.phasesTitle')}</p>
      </div>
      <div
        className="mt-2 flex h-[10px] gap-[2px] overflow-hidden rounded bg-surface-3"
        role="img"
        aria-label={summary}
      >
        {payload.phases.map((phase) => {
          const duration = Math.max(0, phase.end_year - phase.start_year);
          return (
            <span
              key={phase.key}
              className="block h-full bg-line-strong"
              style={{ flexGrow: duration || 0.1, flexBasis: 0 }}
              aria-hidden="true"
            />
          );
        })}
      </div>
      <ol className="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-2 xl:grid-cols-4">
        {payload.phases.map((phase, index) => (
          <li key={phase.key} className="min-w-0">
            <p className="text-xs font-semibold leading-4 text-ink-2">
              {index + 1}. {getLocalized(phase.label, locale)}
            </p>
            <p className="tabular-nums text-[11px] leading-4 text-muted">
              {t('overview.phaseYears', {
                start: formatYear(phase.start_year, locale),
                end: formatYear(phase.end_year, locale),
              })}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function AnnualCashflowChart({ payload, id }: { payload: CashflowPayload; id?: string }) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const theme = useCaseStore((state) => state.theme);
  const defaults = useCaseStore((state) => state.defaults);
  const result = useCaseStore((state) => state.result);
  const chartRef = useRef<EChartsInstance | null>(null);
  const unit = useUnit(payload);
  const priceYear = result?.meta.price_year ?? defaults?.price_year ?? null;
  const currency = defaults?.currency ?? 'EUR';
  const labels: CashflowLabels = {
    revenue: t('overview.revenue'),
    capex: t('overview.capex'),
    opex: t('overview.opex'),
    net: t('overview.net'),
    cumulative: t('overview.cumulativeSeries'),
    year: t('overview.year'),
    peak: t('overview.peakFunding'),
    zero: t('overview.zeroLine'),
  };
  const option = useMemo(
    () =>
      buildAnnualCashflowOption(payload, {
        theme,
        locale,
        priceYear,
        currency,
        labels,
      }),
    [payload, theme, locale, priceYear, currency, labels.revenue, labels.capex, labels.opex, labels.net, labels.year],
  );

  const presentKeys: CashflowSeries['key'][] = ['revenue', 'capex', 'opex', 'net'];
  const signedValues = (series: CashflowSeries) =>
    series.key === 'capex' || series.key === 'opex'
      ? series.values.map((value) => (isFiniteNumber(value) ? -Math.abs(value) : value))
      : series.values;
  const present = presentKeys
    .map((key) => payload.series.find((series) => series.key === key))
    .filter((series): series is CashflowSeries => Boolean(series));
  const columns = [
    { key: 'year', label: t('overview.year'), align: 'left' as const },
    ...present.map((series) => ({
      key: series.key,
      label: `${seriesLabel(series, locale)} (${unit})`,
      align: 'right' as const,
    })),
  ];
  const table: TableSpec = {
    caption: `${t('overview.annualCash')} — ${unit}`,
    columns,
    rows: payload.years.map((year, index) => {
      const row: Record<string, string> = { year: String(year) };
      for (const series of present) {
        const value = signedValues(series)[index];
        const formatted = formatMetricValue(value, payload.y_unit, locale, priceYear, currency);
        row[series.key] = formatted.unavailable ? '—' : formatted.value;
      }
      return row;
    }),
  };
  const csv = toCsv(
    ['year', ...present.map((series) => series.key)],
    payload.years.map((year, index) => [year, ...present.map((series) => signedValues(series)[index])]),
  );
  const ariaLabel = `${t('overview.annualCash')}. ${unit}. ${t('overview.valuesSigned')}`;

  return (
    <ChartCard
      id={id}
      title={t('overview.annualCash')}
      subtitle={t('overview.annualCashSubtitle')}
      unit={unit}
      chartRef={chartRef}
      table={table}
      csv={csv}
      exportBase={t('overview.annualCash')}
    >
      {payload.years.length > 0 ? (
        <>
          <EChart option={option} height={300} ariaLabel={ariaLabel} chartRef={chartRef} />
          <p className="mt-1 px-1 text-[11px] text-muted">{t('overview.valuesSigned')}</p>
        </>
      ) : (
        <p className="py-10 text-center text-sm text-muted">{t('charts.noData')}</p>
      )}
    </ChartCard>
  );
}

export function CumulativeCashChart({ payload, id }: { payload: CashflowPayload; id?: string }) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const theme = useCaseStore((state) => state.theme);
  const defaults = useCaseStore((state) => state.defaults);
  const result = useCaseStore((state) => state.result);
  const chartRef = useRef<EChartsInstance | null>(null);
  const unit = useUnit(payload);
  const priceYear = result?.meta.price_year ?? defaults?.price_year ?? null;
  const currency = defaults?.currency ?? 'EUR';
  const labels: CashflowLabels = {
    revenue: t('overview.revenue'),
    capex: t('overview.capex'),
    opex: t('overview.opex'),
    net: t('overview.net'),
    cumulative: t('overview.cumulativeSeries'),
    year: t('overview.year'),
    peak: t('overview.peakFunding'),
    zero: t('overview.zeroLine'),
  };
  const option = useMemo(
    () =>
      buildCumulativeCashflowOption(payload, {
        theme,
        locale,
        priceYear,
        currency,
        labels,
      }),
    [payload, theme, locale, priceYear, currency, labels.cumulative, labels.year, labels.peak],
  );
  const cumulative = payload.series.find((series) => series.key === 'cumulative');
  const values = cumulative?.values ?? [];
  const finiteValues = values.filter((value) => isFiniteNumber(value));
  const minimum = finiteValues.length > 0 ? Math.min(...finiteValues) : null;
  const kpiPeak = result?.kpis.peak_funding;
  const table: TableSpec = {
    caption: `${t('overview.cumulativeCash')} — ${unit}`,
    columns: [
      { key: 'year', label: t('overview.year'), align: 'left' },
      { key: 'cumulative', label: `${seriesLabel(cumulative, locale) || t('overview.cumulativeSeries')} (${unit})`, align: 'right' },
    ],
    rows: payload.years.map((year, index) => {
      const formatted = formatMetricValue(values[index], payload.y_unit, locale, priceYear, currency);
      return { year: String(year), cumulative: formatted.unavailable ? '—' : formatted.value };
    }),
  };
  const csv = toCsv(
    ['year', 'cumulative'],
    payload.years.map((year, index) => [year, values[index] ?? null]),
  );
  const peakFormatted = isFiniteNumber(minimum)
    ? formatMetricValue(Math.abs(minimum), payload.y_unit, locale, priceYear, currency)
    : null;
  const kpiPeakFormatted =
    kpiPeak && isFiniteNumber(kpiPeak.median)
      ? formatMetricValue(kpiPeak.median, kpiPeak.unit, locale, priceYear, currency)
      : null;
  const ariaLabel = `${t('overview.cumulativeCash')}. ${unit}. ${t('overview.peakNote')}${
    peakFormatted ? ` ${t('overview.peakFunding')}: ${peakFormatted.value} ${peakFormatted.unit}` : ''
  }`;

  return (
    <ChartCard
      id={id}
      title={t('overview.cumulativeCash')}
      subtitle={t('overview.cumulativeCashSubtitle')}
      unit={unit}
      chartRef={chartRef}
      table={table}
      csv={csv}
      exportBase={t('overview.cumulativeCash')}
    >
      {payload.years.length > 0 ? (
        <>
          <EChart option={option} height={260} ariaLabel={ariaLabel} chartRef={chartRef} />
          <p className="mt-1 px-1 text-[11px] text-muted">
            {t('overview.peakNote')}
            {kpiPeakFormatted
              ? ` · ${t('overview.peakFunding')}: ${kpiPeakFormatted.value} ${kpiPeakFormatted.unit}`
              : peakFormatted
                ? ` · ${t('overview.peakFunding')}: ${peakFormatted.value} ${peakFormatted.unit}`
                : ''}
          </p>
        </>
      ) : (
        <p className="py-10 text-center text-sm text-muted">{t('charts.noData')}</p>
      )}
    </ChartCard>
  );
}

