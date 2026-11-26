import { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { DistributionPayload, Kpi } from '../../api/types';
import { useCaseStore } from '../../stores/useCaseStore';
import {
  buildDistributionOption,
  distributionTableData,
  type DistributionLabels,
} from '../../lib/chartOptions';
import {
  formatInteger,
  formatNumber,
  formatPercent,
  formatUnit,
  isFiniteNumber,
} from '../../lib/format';
import { toCsv } from '../../lib/export';
import type { EChartsInstance } from '../../lib/echarts';
import { EChart } from '../EChart';
import { ChartCard } from '../ChartCard';
import type { TableSpec } from '../DataTable';

type Props = {
  payload: DistributionPayload;
  kpi: Kpi;
  title: string;
  zeroLabel?: string;
  id?: string;
  compact?: boolean;
  height?: number;
  printMode?: boolean;
};

function ReferenceKey({
  kind,
  label,
  value,
}: {
  kind: 'p10' | 'p50' | 'p90' | 'target' | 'zero';
  label: string;
  value: string;
}) {
  const swatchClass =
    kind === 'p50'
      ? 'border-t-2 border-t-ink'
      : kind === 'target'
        ? 'border-t border-dashed border-t-warn-strong'
        : kind === 'zero'
          ? 'border-t border-dashed border-t-line-strong'
          : 'border-t border-t-muted';
  return (
    <div className="flex items-baseline gap-1.5">
      <span className={`mt-[1px] inline-block w-4 ${swatchClass}`} aria-hidden="true" />
      <dt>{label}</dt>
      <dd className="tabular-nums text-ink">{value}</dd>
    </div>
  );
}

export function DistributionSummary({ payload }: { payload: DistributionPayload }) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const markerValue = (value: number | null | undefined) =>
    formatNumber(value, locale, { maximumSignificantDigits: 3 });
  return (
    <dl className="mb-2 flex flex-wrap gap-x-4 gap-y-1 px-1 text-[11px] leading-4 text-muted">
      <ReferenceKey kind="p10" label="P10" value={markerValue(payload.markers?.p10)} />
      <ReferenceKey kind="p50" label="P50" value={markerValue(payload.markers?.p50)} />
      <ReferenceKey kind="p90" label="P90" value={markerValue(payload.markers?.p90)} />
      {isFiniteNumber(payload.target_line) ? (
        <ReferenceKey kind="target" label={t('overview.targetLine')} value={markerValue(payload.target_line)} />
      ) : null}
      {isFiniteNumber(payload.zero_line) ? (
        <ReferenceKey kind="zero" label={t('overview.zeroLine')} value={markerValue(payload.zero_line)} />
      ) : null}
    </dl>
  );
}

export function DistributionChart({
  payload,
  kpi,
  title,
  zeroLabel,
  id,
  compact = false,
  height = 320,
  printMode = false,
}: Props) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const theme = useCaseStore((state) => state.theme);
  const defaults = useCaseStore((state) => state.defaults);
  const result = useCaseStore((state) => state.result);
  const chartRef = useRef<EChartsInstance | null>(null);
  const priceYear = result?.meta.price_year ?? defaults?.price_year ?? null;
  const currency = defaults?.currency ?? 'EUR';
  const unit = formatUnit(payload.unit || kpi.unit, priceYear, currency);
  const nSamples = result?.meta.n_samples;

  const labels: DistributionLabels = {
    frequency: t('overview.frequency'),
    cumulative: t('overview.cumulative'),
    target: t('overview.targetLine'),
    zero: zeroLabel ?? t('overview.zeroLine'),
    p10: 'P10',
    p50: 'P50',
    p90: 'P90',
  };

  const option = useMemo(
    () =>
      buildDistributionOption(payload, {
        theme,
        locale,
        priceYear,
        currency,
        compact,
        labels,
      }),
    [payload, theme, locale, priceYear, currency, compact, zeroLabel, labels.target, labels.zero, labels.frequency, labels.cumulative],
  );

  const ariaLabel = `${title}. ${t('kpi.rangeValue', {
    p10: formatNumber(payload.markers?.p10, locale, { maximumSignificantDigits: 3 }),
    p90: formatNumber(payload.markers?.p90, locale, { maximumSignificantDigits: 3 }),
  })}. ${unit}. ${t('overview.pMarkers')}`;

  const rows = distributionTableData(payload);
  const table: TableSpec = {
    caption: `${title} — ${unit}`,
    columns: [
      { key: 'from', label: t('overview.bins'), align: 'left' },
      { key: 'count', label: t('overview.count'), align: 'right' },
      { key: 'cdf', label: t('overview.cdf'), align: 'right' },
    ],
    rows: rows.map((row) => ({
      from: `${formatNumber(row.start, locale, { maximumSignificantDigits: 3 })} – ${formatNumber(row.end, locale, { maximumSignificantDigits: 3 })}`,
      count: formatInteger(row.count, locale),
      cdf: isFiniteNumber(row.cdf) ? formatPercent(row.cdf, locale) : '—',
    })),
  };

  const csv = toCsv(
    ['bin_start', 'bin_end', 'count', 'cdf'],
    rows.map((row) => [row.start, row.end, row.count, row.cdf]),
  );

  const subtitle = `${t('overview.distributionSubtitle', {
    n: nSamples === undefined ? '—' : formatInteger(nSamples, locale),
  })}`;

  if (!printMode) {
    return (
      <ChartCard
        id={id}
        title={title}
        subtitle={subtitle}
        unit={unit}
        chartRef={chartRef}
        table={table}
        csv={csv}
        exportBase={title}
      >
        <DistributionSummary payload={payload} />
        {rows.length > 0 ? (
          <EChart option={option} height={height} ariaLabel={ariaLabel} chartRef={chartRef} />
        ) : (
          <p className="py-10 text-center text-sm text-muted">{t('charts.noData')}</p>
        )}
      </ChartCard>
    );
  }

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h3 className="text-xs font-semibold text-ink">{title}</h3>
        <span className="text-[10px] text-muted">{unit}</span>
      </div>
      <EChart option={option} height={height} ariaLabel={ariaLabel} />
    </div>
  );
}
