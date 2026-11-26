import { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { AlternativeComparison, ComparisonItem } from '../../api/types';
import { useCaseStore } from '../../stores/useCaseStore';
import {
  buildAlternativeOption,
  buildComparisonBarOption,
  comparisonTableRows,
  type ComparisonMetric,
} from '../../lib/chartOptions';
import {
  formatMetricValue,
  formatNumber,
  formatPercentAuto,
  formatUnit,
  getLocalized,
  isFiniteNumber,
} from '../../lib/format';
import { toCsv } from '../../lib/export';
import type { EChartsInstance } from '../../lib/echarts';
import { EChart } from '../EChart';
import { ChartCard } from '../ChartCard';
import { DataTable, type TableSpec } from '../DataTable';
import { TagBadge } from '../Badge';

export function ComparisonBars({
  items,
  metric,
  id,
}: {
  items: ComparisonItem[];
  metric: ComparisonMetric;
  id?: string;
}) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const theme = useCaseStore((state) => state.theme);
  const defaults = useCaseStore((state) => state.defaults);
  const result = useCaseStore((state) => state.result);
  const chartRef = useRef<EChartsInstance | null>(null);
  const priceYear = result?.meta.price_year ?? defaults?.price_year ?? null;
  const currency = defaults?.currency ?? 'EUR';
  const unit = formatUnit(metric === 'lcoe' ? 'EUR/MWh' : 'EUR m', priceYear, currency);
  const title = metric === 'lcoe' ? t('compare.lcoeChart') : t('compare.npvChart');
  const option = useMemo(
    () =>
      buildComparisonBarOption(items, metric, {
        theme,
        locale,
        priceYear,
        currency,
        valueLabel: metric === 'lcoe' ? t('compare.lcoe') : t('compare.npv'),
        zeroLabel: t('overview.zeroLine'),
      }),
    [items, metric, theme, locale, priceYear, currency],
  );
  const valueOf = (item: ComparisonItem) => (metric === 'lcoe' ? item.lcoe_eur_mwh : item.npv_eur_m);
  const table: TableSpec = {
    caption: `${title} — ${unit}`,
    columns: [
      { key: 'label', label: t('compare.item'), align: 'left' },
      { key: 'value', label: unit, align: 'right' },
      { key: 'tag', label: t('source.tag'), align: 'left' },
    ],
    rows: items.map((item) => ({
      label: item.label[locale],
      value: formatNumber(valueOf(item), locale, { maximumSignificantDigits: 3 }),
      tag: <TagBadge tag={item.tag} />,
    })),
  };
  const csv = toCsv(
    ['key', 'label_it', 'label_en', 'metric', 'value', 'unit', 'tag'],
    items.map((item) => [
      item.key,
      item.label.it,
      item.label.en,
      metric,
      valueOf(item),
      metric === 'lcoe' ? 'EUR/MWh' : 'EUR m',
      item.tag,
    ]),
  );
  const height = Math.max(190, items.length * 38 + 80);
  const ariaLabel = `${title}. ${unit}. ${t('compare.chartNote')}`;

  return (
    <ChartCard
      id={id}
      title={title}
      subtitle={t('compare.chartNote')}
      unit={unit}
      chartRef={chartRef}
      table={table}
      csv={csv}
      exportBase={`${title}-${metric}`}
    >
      {items.length > 0 ? (
        <EChart option={option} height={height} ariaLabel={ariaLabel} chartRef={chartRef} />
      ) : (
        <p className="py-10 text-center text-sm text-muted">{t('compare.noComparisons')}</p>
      )}
    </ChartCard>
  );
}

export function ComparisonTable({
  items,
  caption,
  dashKeys = [],
  minWidth = 780,
}: {
  items: ComparisonItem[];
  caption: string;
  dashKeys?: string[];
  minWidth?: number;
}) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const defaults = useCaseStore((state) => state.defaults);
  const result = useCaseStore((state) => state.result);
  const priceYear = result?.meta.price_year ?? defaults?.price_year ?? null;
  const currency = defaults?.currency ?? 'EUR';
  const lcoeUnit = formatUnit('EUR/MWh', priceYear, currency);
  const millionUnit = formatUnit('EUR m', priceYear, currency);
  const rows = comparisonTableRows(items, locale);
  const table: TableSpec = {
    caption,
    columns: [
      { key: 'label', label: t('compare.item'), align: 'left' },
      { key: 'lcoe', label: lcoeUnit, align: 'right' },
      { key: 'npv', label: millionUnit, align: 'right' },
      { key: 'irr', label: t('compare.irr'), align: 'right' },
      { key: 'peak', label: `${t('compare.peakFunding')}`, align: 'right' },
      { key: 'wacc', label: t('compare.wacc'), align: 'right' },
      { key: 'tag', label: t('source.tag'), align: 'left' },
    ],
    rows: rows.map((row) => {
      const unavailable = dashKeys.includes(row.key);
      return {
        label: (
          <div>
            <span className="text-ink">{row.label}</span>
            {row.detail ? <span className="block text-[11px] text-muted">{row.detail}</span> : null}
          </div>
        ),
        lcoe: formatNumber(row.lcoe, locale, { maximumSignificantDigits: 3 }),
        npv: unavailable ? '—' : formatNumber(row.npv, locale, { maximumSignificantDigits: 3 }),
        irr: unavailable
          ? '—'
          : isFiniteNumber(row.irr)
            ? formatPercentAuto(row.irr, locale)
            : '—',
        peak: unavailable ? '—' : formatNumber(row.peak, locale, { maximumSignificantDigits: 3 }),
        wacc: formatPercentAuto(row.wacc, locale),
        tag: <TagBadge tag={row.tag} />,
      };
    }),
  };
  if (items.length === 0) {
    return <p className="text-sm text-muted">{t('compare.noComparisons')}</p>;
  }
  return <DataTable table={table} maxHeight={420} minWidth={minWidth} />;
}

export function AlternativeBarChart({ comparison }: { comparison: AlternativeComparison }) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const theme = useCaseStore((state) => state.theme);
  const defaults = useCaseStore((state) => state.defaults);
  const result = useCaseStore((state) => state.result);
  const chartRef = useRef<EChartsInstance | null>(null);
  const priceYear = result?.meta.price_year ?? defaults?.price_year ?? null;
  const currency = defaults?.currency ?? 'EUR';
  const unit = formatUnit('EUR/MWh', priceYear, currency);
  const title = t('compare.lcoeAlternativeChart');
  const option = useMemo(
    () =>
      buildAlternativeOption(
        comparison.nuclear.lcoe_eur_mwh,
        comparison.alternative.lcoe_eur_mwh,
        comparison.firming_adder_eur_mwh,
        {
          theme,
          locale,
          priceYear,
          currency,
          nuclearLabel: t('compare.nuclear'),
          alternativeLabel: t('compare.alternative'),
          baseLabel: t('compare.baseLcoe'),
          adderLabel: t('compare.financingAdder'),
        },
      ),
    [comparison, theme, locale, priceYear, currency],
  );
  const table: TableSpec = {
    caption: `${title} — ${unit}`,
    columns: [
      { key: 'item', label: t('compare.item'), align: 'left' },
      { key: 'lcoe', label: t('compare.baseLcoe'), align: 'right' },
      { key: 'adder', label: t('compare.financingAdder'), align: 'right' },
      { key: 'tag', label: t('source.tag'), align: 'left' },
    ],
    rows: [
      {
        item: t('compare.nuclear'),
        lcoe: formatNumber(comparison.nuclear.lcoe_eur_mwh, locale, { maximumSignificantDigits: 3 }),
        adder: '—',
        tag: <TagBadge tag={comparison.nuclear.tag} />,
      },
      {
        item: t('compare.alternative'),
        lcoe: formatNumber(comparison.alternative.lcoe_eur_mwh, locale, { maximumSignificantDigits: 3 }),
        adder: formatNumber(comparison.firming_adder_eur_mwh, locale, { maximumSignificantDigits: 3 }),
        tag: <TagBadge tag={comparison.alternative.tag} />,
      },
    ],
  };
  const csv = toCsv(
    ['item', 'lcoe_eur_mwh', 'firming_adder_eur_mwh', 'tag'],
    [
      [comparison.nuclear.key, comparison.nuclear.lcoe_eur_mwh, 0, comparison.nuclear.tag],
      [
        comparison.alternative.key,
        comparison.alternative.lcoe_eur_mwh,
        comparison.firming_adder_eur_mwh,
        comparison.alternative.tag,
      ],
    ],
  );
  const ariaLabel = `${title}. ${unit}. ${t('compare.alternativeCaveat')}`;

  return (
    <ChartCard
      title={title}
      subtitle={t('compare.alternativeCaveat')}
      unit={unit}
      chartRef={chartRef}
      table={table}
      csv={csv}
      exportBase={title}
    >
      <EChart option={option} height={210} ariaLabel={ariaLabel} chartRef={chartRef} />
    </ChartCard>
  );
}

export function AlternativeMetrics({ comparison }: { comparison: AlternativeComparison }) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const defaults = useCaseStore((state) => state.defaults);
  const result = useCaseStore((state) => state.result);
  const priceYear = result?.meta.price_year ?? defaults?.price_year ?? null;
  const currency = defaults?.currency ?? 'EUR';
  const emissions = formatMetricValue(
    comparison.emissions_avoided_t_per_mwh,
    'tCO₂/MWh',
    locale,
    null,
    currency,
  );
  const abatement =
    comparison.abatement_cost_eur_t === null
      ? null
      : formatMetricValue(comparison.abatement_cost_eur_t, 'EUR/tCO₂', locale, priceYear, currency);
  const adder = formatMetricValue(
    comparison.firming_adder_eur_mwh,
    'EUR/MWh',
    locale,
    priceYear,
    currency,
  );
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="hairline-card px-3 py-2">
        <p className="text-xs text-muted">{t('compare.emissionsAvoided')}</p>
        <p className="mt-1 text-base font-semibold tabular-nums text-ink">
          {emissions.value}{' '}
          <span className="text-xs font-normal text-muted">{emissions.unit}</span>
        </p>
      </div>
      <div className="hairline-card px-3 py-2">
        <p className="text-xs text-muted">{t('compare.abatementCost')}</p>
        <p className="mt-1 text-base font-semibold tabular-nums text-ink">
          {abatement ? (
            <>
              {abatement.value}{' '}
              <span className="text-xs font-normal text-muted">{abatement.unit}</span>
            </>
          ) : (
            <span className="text-sm font-normal text-muted">{t('compare.abatementUnavailable')}</span>
          )}
        </p>
      </div>
      <div className="hairline-card px-3 py-2">
        <p className="text-xs text-muted">{t('compare.firmingAdder')}</p>
        <p className="mt-1 text-base font-semibold tabular-nums text-ink">
          {adder.value}{' '}
          <span className="text-xs font-normal text-muted">{adder.unit}</span>
        </p>
      </div>
    </div>
  );
}

export function alternativeNote(comparison: AlternativeComparison, locale: 'it' | 'en'): string {
  return getLocalized(comparison.note, locale);
}
