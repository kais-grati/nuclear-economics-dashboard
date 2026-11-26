import { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { HeatmapPayload } from '../../api/types';
import { useCaseStore } from '../../stores/useCaseStore';
import { buildHeatmapOption, getHeatmapScale, normalizeHeatmapMatrix } from '../../lib/chartOptions';
import {
  formatAxisTick,
  formatMetricValue,
  formatUnit,
  formatPercent,
  getLocalized,
  isFiniteNumber,
  isFractionUnit,
} from '../../lib/format';
import { toCsv } from '../../lib/export';
import type { EChartsInstance } from '../../lib/echarts';
import { EChart } from '../EChart';
import { ChartCard } from '../ChartCard';
import type { TableSpec } from '../DataTable';

function HeatmapLegend({
  heatmap,
  scale,
}: {
  heatmap: HeatmapPayload;
  scale: ReturnType<typeof getHeatmapScale>;
}) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const defaults = useCaseStore((state) => state.defaults);
  const result = useCaseStore((state) => state.result);
  const priceYear = result?.meta.price_year ?? defaults?.price_year ?? null;
  const currency = defaults?.currency ?? 'EUR';
  const formatValue = (value: number) => {
    const formatted = formatMetricValue(value, heatmap.z_unit, locale, priceYear, currency);
    return `${formatted.value} ${formatted.unit}`.trim();
  };
  const minLabel = formatValue(scale.min);
  const maxLabel = formatValue(scale.max);
  const midLabel = scale.diverging ? formatValue(0) : formatValue((scale.min + scale.max) / 2);
  const gradient = `linear-gradient(90deg, ${scale.colors.join(', ')})`;
  return (
    <div className="mt-3 px-1">
      <div
        className="h-[10px] w-full rounded-sm border border-line"
        style={{ background: gradient }}
        role="img"
        aria-label={`${t('risk.heatmapsTitle')}: ${minLabel} — ${scale.diverging ? formatValue(0) : t('risk.heatmapMid')} — ${maxLabel}`}
      />
      <div className="mt-1 flex justify-between gap-2 text-[10px] tabular-nums text-muted">
        <span>{minLabel}</span>
        <span>{midLabel}</span>
        <span>{maxLabel}</span>
      </div>
    </div>
  );
}

export function HeatmapCard({ heatmap, id }: { heatmap: HeatmapPayload; id?: string }) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const theme = useCaseStore((state) => state.theme);
  const defaults = useCaseStore((state) => state.defaults);
  const result = useCaseStore((state) => state.result);
  const chartRef = useRef<EChartsInstance | null>(null);
  const priceYear = result?.meta.price_year ?? defaults?.price_year ?? null;
  const currency = defaults?.currency ?? 'EUR';
  const title = getLocalized(heatmap.title, locale);
  const xUnit = formatUnit(heatmap.x_unit, priceYear, currency);
  const yUnit = formatUnit(heatmap.y_unit, priceYear, currency);
  const zUnit = formatUnit(heatmap.z_unit, priceYear, currency);
  const xFraction = isFractionUnit(heatmap.x_unit);
  const yFraction = isFractionUnit(heatmap.y_unit);
  const zAccess = useMemo(() => normalizeHeatmapMatrix(heatmap), [heatmap]);
  const scale = useMemo(() => getHeatmapScale(heatmap, theme), [heatmap, theme]);
  const option = useMemo(
    () =>
      buildHeatmapOption(heatmap, {
        theme,
        locale,
        priceYear,
        currency,
        currentLabel: t('badges.current'),
      }),
    [heatmap, theme, locale, priceYear, currency],
  );

  const columns = [
    {
      key: 'y',
      label: `${getLocalized(heatmap.y_label, locale)}${yFraction ? '' : ` · ${yUnit}`}`,
      align: 'left' as const,
    },
    ...heatmap.x.map((value, index) => ({
      key: `x-${index}`,
      label: xFraction ? formatPercent(value, locale, { digits: 2 }) : formatAxisTick(value, locale),
      align: 'right' as const,
    })),
  ];
  const table: TableSpec = {
    caption: `${title} — ${getLocalized(heatmap.x_label, locale)} × ${getLocalized(heatmap.y_label, locale)} (${zUnit})`,
    columns,
    rows: heatmap.y.map((yValue, yi) => {
      const row: Record<string, string> = {
        y: yFraction ? formatPercent(yValue, locale, { digits: 2 }) : formatAxisTick(yValue, locale),
      };
      heatmap.x.forEach((_, xi) => {
        const value = zAccess(xi, yi);
        if (!isFiniteNumber(value)) {
          row[`x-${xi}`] = '—';
          return;
        }
        const formatted = formatMetricValue(value, heatmap.z_unit, locale, priceYear, currency);
        row[`x-${xi}`] = formatted.value;
      });
      return row;
    }),
  };
  const csv = toCsv(
    ['x', 'y', 'z', 'x_unit', 'y_unit', 'z_unit'],
    heatmap.x.flatMap((xValue, xi) =>
      heatmap.y.map((yValue, yi) => [xValue, yValue, zAccess(xi, yi), heatmap.x_unit, heatmap.y_unit, heatmap.z_unit]),
    ),
  );
  const currentValue = zAccess(
    heatmap.x.findIndex((value) => value === heatmap.current.x),
    heatmap.y.findIndex((value) => value === heatmap.current.y),
  );
  const currentFormatted = isFiniteNumber(currentValue)
    ? formatMetricValue(currentValue, heatmap.z_unit, locale, priceYear, currency)
    : null;
  const ariaLabel = `${title}. ${getLocalized(heatmap.x_label, locale)} (${xUnit}) × ${getLocalized(heatmap.y_label, locale)} (${yUnit}). ${t('risk.heatmapCurrent')}${
    currentFormatted ? ` ${t('badges.current')}: ${currentFormatted.value} ${currentFormatted.unit}` : ''
  }`;
  const hasData = heatmap.x.length > 0 && heatmap.y.length > 0;

  return (
    <ChartCard
      id={id}
      title={title}
      subtitle={`${t('risk.heatmapCurrent')} · ${t('charts.contours')}`}
      unit={zUnit}
      chartRef={chartRef}
      table={table}
      csv={csv}
      exportBase={title}
    >
      {hasData ? (
        <>
          <EChart option={option} height={360} ariaLabel={ariaLabel} chartRef={chartRef} />
          <HeatmapLegend heatmap={heatmap} scale={scale} />
        </>
      ) : (
        <p className="py-10 text-center text-sm text-muted">{t('charts.noData')}</p>
      )}
    </ChartCard>
  );
}

export function HeatmapGrid({ heatmaps }: { heatmaps: Record<string, HeatmapPayload> }) {
  const { t } = useTranslation();
  const entries = Object.entries(heatmaps);
  if (entries.length === 0) {
    return <p className="text-sm text-muted">{t('risk.noHeatmaps')}</p>;
  }
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {entries.map(([key, heatmap]) => (
        <HeatmapCard key={key} heatmap={heatmap} id={`heatmap-${key.replace(/[^a-zA-Z0-9_-]/g, '-')}`} />
      ))}
    </div>
  );
}
