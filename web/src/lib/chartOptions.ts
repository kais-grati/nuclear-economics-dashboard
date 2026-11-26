import type { EChartsOption } from 'echarts';
import type {
  CashflowPayload,
  CashflowSeries,
  ComparisonItem,
  DistributionPayload,
  HeatmapPayload,
  Locale,
  SobolItem,
  TornadoItem,
} from '../api/types';
import type { Theme } from '../stores/useCaseStore';
import {
  axisLabelStyle,
  axisLineStyle,
  chartTheme,
  divergingNpvColors,
  FONT_FAMILY,
  legendStyle,
  SERIES_COLORS,
  splitLineStyle,
  TAG_COLORS,
  tooltipBase,
  VIRIDIS,
  type ChartTheme,
} from './chartTheme';
import {
  escapeHtml,
  formatAxisTick,
  formatMetricValue,
  formatNumber,
  formatPercent,
  formatUnit,
  isFiniteNumber,
  isFractionUnit,
} from './format';

export type CommonChartParams = {
  theme: Theme;
  locale: Locale;
  priceYear?: number | null;
  currency?: string;
  compact?: boolean;
};

function font(_t: ChartTheme, compact?: boolean): number {
  return compact ? 10 : 12;
}

function labelStyle(t: ChartTheme, compact?: boolean) {
  return {
    ...axisLabelStyle(t),
    fontSize: font(t, compact),
  };
}

/* -------------------------------------------------------------------------- */
/* Distribution: two linked one-axis panels (histogram above, CDF below)      */
/* -------------------------------------------------------------------------- */

export type DistributionLabels = {
  frequency: string;
  cumulative: string;
  target: string;
  zero: string;
  p10: string;
  p50: string;
  p90: string;
};

type BinGeometry = {
  starts: number[];
  ends: number[];
  counts: number[];
  cdfX: number[];
  cdfY: number[];
};

function distributionGeometry(payload: DistributionPayload): BinGeometry {
  const counts = payload.counts.filter((count) => Number.isFinite(count));
  const bins = payload.bins.filter((value) => Number.isFinite(value));
  let starts: number[] = [];
  let ends: number[] = [];
  if (counts.length === 0) {
    return { starts, ends, counts: [], cdfX: [], cdfY: [] };
  }
  if (bins.length >= counts.length + 1) {
    starts = bins.slice(0, counts.length);
    ends = bins.slice(1, counts.length + 1);
  } else if (bins.length === counts.length) {
    const diffs = bins.slice(1).map((value, index) => Math.abs(value - bins[index]));
    const positive = diffs.filter((value) => value > 0).sort((a, b) => a - b);
    const width = positive[Math.floor(positive.length / 2)] ?? 1;
    starts = bins;
    ends = bins.map((value) => value + width);
  } else if (bins.length > 0) {
    const step = (bins[bins.length - 1] - bins[0]) / Math.max(1, counts.length);
    starts = counts.map((_, index) => (bins[0] ?? 0) + step * index);
    ends = starts.map((value) => value + step);
  } else {
    starts = counts.map((_, index) => index);
    ends = starts.map((value) => value + 1);
  }
  const cdf = payload.cdf.filter((value) => Number.isFinite(value));
  let cdfX: number[] = [];
  if (cdf.length === ends.length) cdfX = ends;
  else if (cdf.length === starts.length) cdfX = starts;
  else if (cdf.length === bins.length) cdfX = bins;
  else if (cdf.length > 0) {
    const min = starts[0] ?? 0;
    const max = ends[ends.length - 1] ?? 1;
    cdfX = cdf.map((_, index) => min + ((max - min) * index) / Math.max(1, cdf.length - 1));
  }
  return { starts, ends, counts, cdfX, cdfY: cdf };
}

export type DistributionRow = {
  start: number;
  end: number;
  count: number;
  cdf: number | null;
};

export function distributionTableData(payload: DistributionPayload): DistributionRow[] {
  const geometry = distributionGeometry(payload);
  return geometry.counts.map((count, index) => ({
    start: geometry.starts[index],
    end: geometry.ends[index],
    count,
    cdf: isFiniteNumber(geometry.cdfY[index]) ? geometry.cdfY[index] : null,
  }));
}

export function buildDistributionOption(
  payload: DistributionPayload,
  params: CommonChartParams & { labels: DistributionLabels },
): EChartsOption {
  const t = chartTheme(params.theme);
  const { labels, compact } = params;
  const geometry = distributionGeometry(payload);
  const finiteValues = [
    ...geometry.starts,
    ...geometry.ends,
    payload.markers?.p10,
    payload.markers?.p50,
    payload.markers?.p90,
    payload.zero_line,
    payload.target_line,
  ].filter((value): value is number => isFiniteNumber(value));
  let xMin = finiteValues.length > 0 ? Math.min(...finiteValues) : 0;
  let xMax = finiteValues.length > 0 ? Math.max(...finiteValues) : 1;
  if (xMin === xMax) {
    xMin -= 0.5;
    xMax += 0.5;
  }
  const padding = (xMax - xMin) * 0.03;
  xMin -= padding;
  xMax += padding;
  const maxCount = Math.max(1, ...geometry.counts);

  const barData = geometry.counts.map((count, index) => [
    geometry.starts[index],
    geometry.ends[index],
    count,
  ]);

  const markerLines = (): Record<string, unknown>[] => {
    const items: Record<string, unknown>[] = [];
    const markerSpec: [number | null | undefined, string, string, string][] = [
      [payload.markers?.p10, labels.p10, t.muted, '1'],
      [payload.markers?.p50, labels.p50, t.ink, '1.5'],
      [payload.markers?.p90, labels.p90, t.muted, '1'],
    ];
    for (const [value, _name, color, width] of markerSpec) {
      if (!isFiniteNumber(value)) continue;
      items.push({
        xAxis: value,
        label: { show: false },
        lineStyle: { color, width: Number(width), type: 'solid' },
      });
    }
    if (isFiniteNumber(payload.zero_line)) {
      items.push({
        xAxis: payload.zero_line,
        label: { show: false },
        lineStyle: { color: t.muted, width: 1, type: 'dashed' },
      });
    }
    if (isFiniteNumber(payload.target_line)) {
      items.push({
        xAxis: payload.target_line,
        label: { show: false },
        lineStyle: { color: t.warning, width: 1, type: 'dashed' },
      });
    }
    return items;
  };

  const formatX = (value: number) => formatAxisTick(value, params.locale);
  const tooltipFormatter = (rawParams: unknown): string => {
    const paramsArray = Array.isArray(rawParams) ? rawParams : [rawParams];
    const first = paramsArray[0] as { axisValue?: number | string; dataIndex?: number } | undefined;
    const axisValue =
      typeof first?.axisValue === 'number'
        ? first.axisValue
        : Number(first?.axisValue ?? first?.dataIndex ?? 0);
    const nearest = geometry.starts.reduce(
      (best, start, index) => {
        const distance = Math.abs((start + geometry.ends[index]) / 2 - axisValue);
        return distance < best.distance ? { index, distance } : best;
      },
      { index: 0, distance: Number.POSITIVE_INFINITY },
    );
    const index = nearest.index;
    const start = geometry.starts[index];
    const end = geometry.ends[index];
    const cdfValue = geometry.cdfY[index];
    const rows = [
      `<div style="font-weight:600;margin-bottom:4px">${escapeHtml(formatX(start))} – ${escapeHtml(formatX(end))}</div>`,
      `<div>${escapeHtml(labels.frequency)}: <b>${escapeHtml(formatNumber(geometry.counts[index] ?? 0, params.locale, { maximumSignificantDigits: 3 }))}</b></div>`,
    ];
    if (isFiniteNumber(cdfValue)) {
      rows.push(
        `<div>${escapeHtml(labels.cumulative)}: <b>${escapeHtml(formatPercent(cdfValue, params.locale))}</b></div>`,
      );
    }
    return rows.join('');
  };

  const option: EChartsOption = {
    animation: false,
    textStyle: { fontFamily: t.font, color: t.ink },
    legend: {
      ...legendStyle(t),
      top: 0,
      right: 0,
      data: [labels.frequency, labels.cumulative],
    },
    tooltip: {
      ...tooltipBase(t),
      trigger: 'axis',
      axisPointer: {
        type: 'line',
        lineStyle: { color: t.axis, width: 1 },
        link: [{ xAxisIndex: 'all' }],
      },
      formatter: tooltipFormatter,
    },
    grid: compact
      ? [
          { left: 38, right: 12, top: 22, height: '50%' },
          { left: 38, right: 12, top: '70%', height: '17%' },
        ]
      : [
          { left: 54, right: 20, top: 30, height: '52%' },
          { left: 54, right: 20, top: '71%', height: '18%' },
        ],
    xAxis: [
      {
        type: 'value',
        gridIndex: 0,
        min: xMin,
        max: xMax,
        axisLine: axisLineStyle(t),
        axisTick: { show: false },
        axisLabel: { show: false },
        splitLine: { show: false },
        axisPointer: { show: true, label: { show: false } },
      },
      {
        type: 'value',
        gridIndex: 1,
        min: xMin,
        max: xMax,
        axisLine: axisLineStyle(t),
        axisTick: { show: false },
        axisLabel: {
          ...labelStyle(t, compact),
          formatter: (value: number) => formatX(value),
          hideOverlap: true,
        },
        splitLine: { show: false },
        axisPointer: { show: true, label: { show: false } },
      },
    ],
    yAxis: [
      {
        type: 'value',
        gridIndex: 0,
        min: 0,
        max: Math.ceil(maxCount * 1.08),
        splitNumber: compact ? 2 : 3,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          ...labelStyle(t, compact),
          formatter: (value: number) =>
            formatNumber(value, params.locale, { maximumSignificantDigits: 2, compact: value >= 10_000 }),
        },
        splitLine: splitLineStyle(t),
      },
      {
        type: 'value',
        gridIndex: 1,
        min: 0,
        max: 1,
        splitNumber: 2,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          ...labelStyle(t, compact),
          formatter: (value: number) => formatPercent(value, params.locale, { digits: 0 }),
        },
        splitLine: splitLineStyle(t),
      },
    ],
    series: [
      {
        type: 'custom',
        name: labels.frequency,
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: barData,
        silent: false,
        encode: { x: [0, 1], y: 2, tooltip: [0, 1, 2] },
        renderItem: (_params: unknown, api: any) => {
          const start = Number(api.value(0));
          const end = Number(api.value(1));
          const count = Number(api.value(2));
          const top = api.coord([start, count]);
          const base = api.coord([start, 0]);
          const right = api.coord([end, 0]);
          const width = Math.max(0, right[0] - top[0] - 2);
          const height = Math.max(0, base[1] - top[1]);
          return {
            type: 'rect',
            shape: { x: top[0] + 1, y: top[1], width, height, r: [2, 2, 0, 0] },
            style: { fill: SERIES_COLORS[0], opacity: 0.92 },
            emphasis: { style: { fill: SERIES_COLORS[0], opacity: 1 } },
          };
        },
        markLine: {
          silent: true,
          symbol: 'none',
          animation: false,
          data: markerLines(),
          emphasis: { disabled: true },
        },
      } as any,
      {
        type: 'line',
        name: labels.cumulative,
        xAxisIndex: 1,
        yAxisIndex: 1,
        data: geometry.cdfX.map((x, index) => [x, geometry.cdfY[index]]),
        showSymbol: false,
        symbolSize: 8,
        lineStyle: { width: 2, color: SERIES_COLORS[1] },
        itemStyle: { color: SERIES_COLORS[1] },
        smooth: false,
        z: 4,
        markLine: {
          silent: true,
          symbol: 'none',
          animation: false,
          data: markerLines(),
          label: { show: false },
          emphasis: { disabled: true },
        },
      },
    ],
  };
  return option;
}

/* -------------------------------------------------------------------------- */
/* Cash flow                                                                  */
/* -------------------------------------------------------------------------- */

export type CashflowLabels = {
  revenue: string;
  capex: string;
  opex: string;
  net: string;
  cumulative: string;
  year: string;
  peak: string;
  zero: string;
};

function localizedSeriesLabel(series: CashflowSeries, labels: CashflowLabels, locale: Locale): string {
  const apiLabel = series.label?.[locale];
  if (apiLabel && apiLabel.trim()) return apiLabel;
  switch (series.key) {
    case 'revenue':
      return labels.revenue;
    case 'capex':
      return labels.capex;
    case 'opex':
      return labels.opex;
    case 'net':
      return labels.net;
    case 'cumulative':
      return labels.cumulative;
    default:
      return series.key;
  }
}

export function buildAnnualCashflowOption(
  payload: CashflowPayload,
  params: CommonChartParams & { labels: CashflowLabels },
): EChartsOption {
  const t = chartTheme(params.theme);
  const { labels, compact } = params;
  const years = payload.years;
  const categories = years.map((year) => String(year));
  const byKey = new Map(payload.series.map((series) => [series.key, series]));
  const componentKeys: CashflowSeries['key'][] = ['revenue', 'capex', 'opex'];
  const componentColors = [SERIES_COLORS[0], SERIES_COLORS[1], SERIES_COLORS[2]];
  const bars = componentKeys
    .map((key, index) => {
      const series = byKey.get(key);
      if (!series) return null;
      const signedValues =
        key === 'capex' || key === 'opex'
          ? series.values.map((value) => (isFiniteNumber(value) ? -Math.abs(value) : value))
          : series.values;
      return {
        type: 'bar' as const,
        name: localizedSeriesLabel(series, labels, params.locale),
        data: signedValues,
        barMaxWidth: compact ? 5 : 10,
        barGap: '10%',
        itemStyle: { color: componentColors[index] },
        emphasis: { focus: 'series' as const },
        z: 2,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const net = byKey.get('net');
  const netSeries = net
    ? {
        type: 'line' as const,
        name: localizedSeriesLabel(net, labels, params.locale),
        data: net.values,
        showSymbol: false,
        symbolSize: 8,
        lineStyle: { width: 2, color: t.ink },
        itemStyle: { color: t.ink },
        z: 5,
        markLine: {
          symbol: 'none',
          silent: true,
          animation: false,
          data: [{ yAxis: 0 }],
          lineStyle: { color: t.axis, width: 1, type: 'solid' },
          label: { show: false },
        },
        markPoint: {
          symbol: 'circle',
          symbolSize: 8,
          itemStyle: { color: t.ink, borderColor: t.surface, borderWidth: 2 },
          label: {
            show: true,
            position: 'right',
            color: t.ink,
            fontSize: font(t, compact),
            fontFamily: t.font,
            formatter: (value: any) => {
              if (!value?.value) return '';
              return formatAxisTick(Number(value.value), params.locale);
            },
          },
          data:
            net.values.length > 0
              ? [{ coord: [String(years[years.length - 1]), net.values[net.values.length - 1]] }]
              : [],
        },
      }
    : null;

  const allSeries = [...bars, ...(netSeries ? [netSeries] : [])];
  const legendData = allSeries.map((series) => series.name);

  return {
    animation: false,
    textStyle: { fontFamily: t.font, color: t.ink },
    legend: {
      ...legendStyle(t),
      top: 0,
      left: 0,
      data: legendData,
    },
    tooltip: {
      ...tooltipBase(t),
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { color: t.axis, width: 1 } },
      formatter: (rawParams: unknown) => {
        const items = (Array.isArray(rawParams) ? rawParams : [rawParams]) as {
          axisValue?: string;
          seriesName?: string;
          value?: number;
          color?: string;
        }[];
        if (items.length === 0) return '';
        const heading = `<div style="font-weight:600;margin-bottom:4px">${escapeHtml(labels.year)} ${escapeHtml(String(items[0]?.axisValue ?? ''))}</div>`;
        return (
          heading +
          items
            .map((item) => {
              const value = typeof item.value === 'number' ? item.value : Number(item.value);
              const formatted = isFiniteNumber(value)
                ? formatMetricValue(value, payload.y_unit, params.locale, params.priceYear, params.currency)
                : { value: '—', unit: '' };
              return `<div style="display:flex;gap:8px;justify-content:space-between;min-width:170px"><span><span style="color:${item.color}">■</span> ${escapeHtml(item.seriesName ?? '')}</span><b style="font-variant-numeric:tabular-nums">${escapeHtml(formatted.value)} ${escapeHtml(formatted.unit)}</b></div>`;
            })
            .join('')
        );
      },
    },
    grid: { left: compact ? 48 : 62, right: compact ? 14 : 22, top: compact ? 28 : 34, bottom: compact ? 28 : 34 },
    xAxis: {
      type: 'category',
      data: categories,
      axisLine: axisLineStyle(t),
      axisTick: { show: false },
      axisLabel: {
        ...labelStyle(t, compact),
        interval: 'auto',
        hideOverlap: true,
      },
    },
    yAxis: {
      type: 'value',
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        ...labelStyle(t, compact),
        formatter: (value: number) => formatAxisTick(value, params.locale),
      },
      splitLine: splitLineStyle(t),
    },
    series: allSeries,
  } as EChartsOption;
}

export function buildCumulativeCashflowOption(
  payload: CashflowPayload,
  params: CommonChartParams & { labels: CashflowLabels; hidePeakLabel?: boolean },
): EChartsOption {
  const t = chartTheme(params.theme);
  const { labels, compact } = params;
  const cumulative = payload.series.find((series) => series.key === 'cumulative');
  const values = cumulative?.values ?? [];
  const years = payload.years;
  let minimumIndex = -1;
  let minimum = Number.POSITIVE_INFINITY;
  values.forEach((value, index) => {
    if (isFiniteNumber(value) && value < minimum) {
      minimum = value;
      minimumIndex = index;
    }
  });

  const peakLabel = isFiniteNumber(minimum)
    ? formatMetricValue(Math.abs(minimum), payload.y_unit, params.locale, params.priceYear, params.currency)
    : null;

  return {
    animation: false,
    textStyle: { fontFamily: t.font, color: t.ink },
    tooltip: {
      ...tooltipBase(t),
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { color: t.axis, width: 1 } },
      formatter: (rawParams: unknown) => {
        const items = (Array.isArray(rawParams) ? rawParams : [rawParams]) as {
          axisValue?: string;
          value?: number;
        }[];
        if (items.length === 0) return '';
        const value = Number(items[0]?.value);
        const formatted = formatMetricValue(value, payload.y_unit, params.locale, params.priceYear, params.currency);
        return `<div style="font-weight:600;margin-bottom:4px">${escapeHtml(labels.year)} ${escapeHtml(String(items[0]?.axisValue ?? ''))}</div><div style="display:flex;gap:8px;justify-content:space-between;min-width:150px"><span>${escapeHtml(labels.cumulative)}</span><b style="font-variant-numeric:tabular-nums">${escapeHtml(formatted.value)} ${escapeHtml(formatted.unit)}</b></div>`;
      },
    },
    grid: { left: compact ? 48 : 62, right: compact ? 14 : 22, top: compact ? 18 : 26, bottom: compact ? 28 : 34 },
    xAxis: {
      type: 'category',
      data: years.map(String),
      boundaryGap: false,
      axisLine: axisLineStyle(t),
      axisTick: { show: false },
      axisLabel: { ...labelStyle(t, compact), interval: 'auto', hideOverlap: true },
    },
    yAxis: {
      type: 'value',
      splitNumber: compact ? 2 : 4,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        ...labelStyle(t, compact),
        formatter: (value: number) => formatAxisTick(value, params.locale),
      },
      splitLine: splitLineStyle(t),
    },
    series: [
      {
        type: 'line',
        name: labels.cumulative,
        data: values,
        showSymbol: false,
        symbolSize: 8,
        smooth: false,
        lineStyle: { width: 2, color: SERIES_COLORS[0] },
        itemStyle: { color: SERIES_COLORS[0] },
        areaStyle: { color: SERIES_COLORS[0], opacity: 0.1 },
        markLine: {
          symbol: 'none',
          silent: true,
          animation: false,
          data: [{ yAxis: 0 }],
          lineStyle: { color: t.axis, width: 1, type: 'solid' },
          label: { show: false },
        },
        markPoint:
          minimumIndex >= 0 && peakLabel
            ? {
                silent: false,
                symbol: 'diamond',
                symbolSize: 9,
                itemStyle: { color: t.warning, borderColor: t.surface, borderWidth: 2 },
                label: {
                  show: !params.hidePeakLabel,
                  position: 'top',
                  distance: 5,
                  color: t.ink,
                  fontFamily: t.font,
                  fontSize: Math.max(9, font(t, compact) - 1),
                  backgroundColor: t.surface,
                  padding: [1, 3],
                  formatter: labels.peak,
                },
                data: [{ coord: [String(years[minimumIndex]), minimum] }],
              }
            : undefined,
      },
    ],
  } as EChartsOption;
}

/* -------------------------------------------------------------------------- */
/* Tornado                                                                    */
/* -------------------------------------------------------------------------- */

export function groupTornadoByUnit(tornado: TornadoItem[]): { unit: string; items: TornadoItem[] }[] {
  const groups = new Map<string, TornadoItem[]>();
  for (const item of tornado) {
    const list = groups.get(item.unit) ?? [];
    list.push(item);
    groups.set(item.unit, list);
  }
  return [...groups.entries()].map(([unit, items]) => ({
    unit,
    items: [...items].sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact)),
  }));
}

export function buildTornadoOption(
  items: TornadoItem[],
  params: CommonChartParams & {
    baseLabel: string;
    rangeLabel: string;
    lowLabel: string;
    highLabel: string;
    impactLabel: string;
    labels: Record<string, string>;
  },
): EChartsOption {
  const t = chartTheme(params.theme);
  const { compact } = params;
  const sorted = [...items].sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));
  const rich = {
    M: { color: TAG_COLORS.M, fontWeight: 700, fontFamily: FONT_FAMILY },
    R: { color: TAG_COLORS.R, fontWeight: 700, fontFamily: FONT_FAMILY },
    A: { color: TAG_COLORS.A, fontWeight: 700, fontFamily: FONT_FAMILY },
  };
  const yLabels = sorted.map((item) => `{${item.tag}|[${item.tag}]} ${params.labels[item.key] ?? item.label[params.locale]}`);
  const lowHigh = sorted.map((item) => {
    const low = Math.min(item.low, item.high);
    const high = Math.max(item.low, item.high);
    return [low, high];
  });
  const bases = sorted.map((item) => item.base);
  const allValues = [...lowHigh.flat(), ...bases].filter((value) => isFiniteNumber(value));
  const min = allValues.length > 0 ? Math.min(...allValues) : 0;
  const max = allValues.length > 0 ? Math.max(...allValues) : 1;
  const pad = (max - min) * 0.08 || 1;

  return {
    animation: false,
    textStyle: { fontFamily: t.font, color: t.ink },
    legend: {
      ...legendStyle(t),
      top: 0,
      right: 0,
      data: [params.rangeLabel, params.baseLabel],
    },
    tooltip: {
      ...tooltipBase(t),
      trigger: 'item',
      formatter: (raw: unknown) => {
        const paramsObj = raw as { dataIndex?: number; seriesName?: string; value?: unknown };
        const index = paramsObj.dataIndex ?? 0;
        const item = sorted[index];
        if (!item) return '';
        const formatted = (value: number) =>
          `${escapeHtml(formatNumber(value, params.locale, { maximumSignificantDigits: 3 }))} ${escapeHtml(formatUnit(item.unit, params.priceYear, params.currency))}`;
        return `<div style="font-weight:600;margin-bottom:4px">[${escapeHtml(item.tag)}] ${escapeHtml(item.label[params.locale])}</div>
          <div style="display:grid;grid-template-columns:auto auto;gap:2px 12px;margin-top:4px">
            <span>${escapeHtml(params.lowLabel)}</span><b style="text-align:right">${formatted(Math.min(item.low, item.high))}</b>
            <span>${escapeHtml(params.baseLabel)}</span><b style="text-align:right">${formatted(item.base)}</b>
            <span>${escapeHtml(params.highLabel)}</span><b style="text-align:right">${formatted(Math.max(item.low, item.high))}</b>
            <span>${escapeHtml(params.impactLabel)}</span><b style="text-align:right">${escapeHtml(formatNumber(item.impact, params.locale, { maximumSignificantDigits: 3 }))}</b>
          </div>`;
      },
    },
    grid: {
      left: compact ? 160 : 230,
      right: compact ? 56 : 72,
      top: compact ? 24 : 30,
      bottom: compact ? 22 : 28,
    },
    xAxis: {
      type: 'value',
      min: min - pad,
      max: max + pad,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        ...labelStyle(t, compact),
        formatter: (value: number) => formatAxisTick(value, params.locale),
      },
      splitLine: splitLineStyle(t),
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: yLabels,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: t.ink,
        fontSize: Math.max(10, font(t, compact)),
        fontFamily: t.font,
        width: compact ? 150 : 220,
        overflow: 'truncate',
        rich,
      },
      splitLine: { show: false },
    },
    series: [
      {
        type: 'custom',
        name: params.rangeLabel,
        coordinateSystem: 'cartesian2d',
        data: lowHigh,
        z: 2,
        renderItem: (renderParams: any, api: any) => {
          const index = renderParams.dataIndex ?? 0;
          const [low, high] = lowHigh[index] ?? [0, 0];
          const category = yLabels[index];
          const start = api.coord([low, category]);
          const end = api.coord([high, category]);
          const y = start[1];
          const x = Math.min(start[0], end[0]);
          const width = Math.abs(end[0] - start[0]);
          const label = formatNumber(
            Math.max(sorted[index]?.low ?? 0, sorted[index]?.high ?? 0),
            params.locale,
            { maximumSignificantDigits: 3 },
          );
          return {
            type: 'group',
            children: [
              {
                type: 'rect',
                shape: { x, y: y - 8, width, height: 16, r: 3 },
                style: { fill: SERIES_COLORS[0], opacity: 0.85 },
              },
              {
                type: 'text',
                style: {
                  x: Math.max(start[0], end[0]) + 6,
                  y,
                  text: label,
                  fill: t.ink,
                  font: `${font(t, compact)}px ${t.font}`,
                  verticalAlign: 'middle',
                },
              },
            ],
          };
        },
        emphasis: { focus: 'series' },
      },
      {
        type: 'scatter',
        name: params.baseLabel,
        data: bases.map((base, index) => [base, yLabels[index]]),
        symbol: 'rect',
        symbolSize: [2, 18],
        itemStyle: { color: t.ink, borderColor: t.surface, borderWidth: 1 },
        z: 4,
      },
    ],
  } as unknown as EChartsOption;
}

/* -------------------------------------------------------------------------- */
/* Sobol                                                                      */
/* -------------------------------------------------------------------------- */

export function buildSobolOption(
  sobol: SobolItem[],
  params: CommonChartParams & { firstLabel: string; totalLabel: string; labels: Record<string, string> },
): EChartsOption {
  const t = chartTheme(params.theme);
  const { compact } = params;
  const sorted = [...sobol].sort((a, b) => b.total_order - a.total_order);
  const fractional = sorted.every(
    (item) => Math.abs(item.first_order) <= 1.5 && Math.abs(item.total_order) <= 1.5,
  );
  const toDisplay = (value: number) => (fractional ? value * 100 : value);
  const yLabels = sorted.map((item) => `{${item.tag}|[${item.tag}]} ${params.labels[item.key] ?? item.label[params.locale]}`);
  const rich = {
    M: { color: TAG_COLORS.M, fontWeight: 700, fontFamily: FONT_FAMILY },
    R: { color: TAG_COLORS.R, fontWeight: 700, fontFamily: FONT_FAMILY },
    A: { color: TAG_COLORS.A, fontWeight: 700, fontFamily: FONT_FAMILY },
  };
  return {
    animation: false,
    textStyle: { fontFamily: t.font, color: t.ink },
    legend: { ...legendStyle(t), top: 0, right: 0, data: [params.firstLabel, params.totalLabel] },
    tooltip: {
      ...tooltipBase(t),
      trigger: 'axis',
      axisPointer: { type: 'none' },
      formatter: (raw: unknown) => {
        const items = (Array.isArray(raw) ? raw : [raw]) as { dataIndex?: number; seriesName?: string; value?: number }[];
        const item = sorted[items[0]?.dataIndex ?? 0];
        if (!item) return '';
        return `<div style="font-weight:600;margin-bottom:4px">[${escapeHtml(item.tag)}] ${escapeHtml(item.label[params.locale])}</div>${items
          .map(
            (entry) =>
              `<div style="display:flex;justify-content:space-between;gap:12px"><span>${escapeHtml(entry.seriesName ?? '')}</span><b>${formatNumber(entry.value ?? 0, params.locale, { maximumSignificantDigits: 3 })}%</b></div>`,
          )
          .join('')}`;
      },
    },
    grid: { left: compact ? 160 : 230, right: compact ? 20 : 30, top: 30, bottom: 28 },
    xAxis: {
      type: 'value',
      min: 0,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        ...labelStyle(t, compact),
        formatter: (value: number) => `${formatNumber(value, params.locale, { maximumSignificantDigits: 2 })}%`,
      },
      splitLine: splitLineStyle(t),
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: yLabels,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: t.ink,
        fontSize: Math.max(10, font(t, compact)),
        fontFamily: t.font,
        width: compact ? 150 : 220,
        overflow: 'truncate',
        rich,
      },
    },
    series: [
      {
        type: 'bar',
        name: params.firstLabel,
        data: sorted.map((item) => toDisplay(item.first_order)),
        barMaxWidth: 12,
        barGap: '15%',
        itemStyle: { color: SERIES_COLORS[0] },
        emphasis: { focus: 'series' },
      },
      {
        type: 'bar',
        name: params.totalLabel,
        data: sorted.map((item) => toDisplay(item.total_order)),
        barMaxWidth: 12,
        itemStyle: { color: SERIES_COLORS[1] },
        emphasis: { focus: 'series' },
      },
    ],
  } as EChartsOption;
}

/* -------------------------------------------------------------------------- */
/* Comparisons                                                                */
/* -------------------------------------------------------------------------- */

export type ComparisonMetric = 'lcoe' | 'npv';

export function buildComparisonBarOption(
  items: ComparisonItem[],
  metric: ComparisonMetric,
  params: CommonChartParams & { valueLabel: string; zeroLabel: string },
): EChartsOption {
  const t = chartTheme(params.theme);
  const { compact } = params;
  const isNpv = metric === 'npv';
  const values = items.map((item) => (isNpv ? item.npv_eur_m : item.lcoe_eur_mwh));
  const unit = isNpv ? 'EUR m' : 'EUR/MWh';
  const displayUnit = formatUnit(unit, params.priceYear, params.currency);
  return {
    animation: false,
    textStyle: { fontFamily: t.font, color: t.ink },
    tooltip: {
      ...tooltipBase(t),
      trigger: 'item',
      formatter: (raw: unknown) => {
        const item = raw as { dataIndex?: number };
        const entry = items[item.dataIndex ?? 0];
        if (!entry) return '';
        const value = isNpv ? entry.npv_eur_m : entry.lcoe_eur_mwh;
        return `<div style="font-weight:600;margin-bottom:4px">${escapeHtml(entry.label[params.locale])}</div><div>${escapeHtml(params.valueLabel)}: <b>${escapeHtml(formatNumber(value, params.locale, { maximumSignificantDigits: 3 }))} ${escapeHtml(displayUnit)}</b></div><div>Tag: ${escapeHtml(entry.tag)}</div>`;
      },
    },
    grid: { left: compact ? 150 : 190, right: compact ? 80 : 110, top: 18, bottom: 24 },
    xAxis: {
      type: 'value',
      min: isNpv ? undefined : 0,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        ...labelStyle(t, compact),
        formatter: (value: number) => formatAxisTick(value, params.locale),
      },
      splitLine: splitLineStyle(t),
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: items.map((item) => `${item.label[params.locale]}`),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: t.ink,
        fontSize: Math.max(10, font(t, compact)),
        fontFamily: t.font,
        width: compact ? 140 : 180,
        overflow: 'truncate',
      },
    },
    series: [
      {
        type: 'bar',
        name: params.valueLabel,
        data: values.map((value) => ({
          value,
          itemStyle: {
            color: isNpv
              ? value < 0
                ? t.negative
                : t.positive
              : SERIES_COLORS[0],
            borderRadius: 2,
          },
          label: {
            show: true,
            position: value < 0 ? 'left' : 'right',
            distance: 5,
            color: t.ink,
            fontSize: Math.max(9, font(t, compact) - 1),
            fontFamily: t.font,
            formatter: () =>
              formatNumber(value, params.locale, { maximumSignificantDigits: 3 }),
          },
        })),
        barMaxWidth: 18,
        z: 2,
        markLine: isNpv
          ? {
              symbol: 'none',
              silent: true,
              animation: false,
              data: [{ xAxis: 0 }],
              lineStyle: { color: t.axis, width: 1, type: 'solid' },
              label: { show: false },
            }
          : undefined,
      },
    ],
  } as EChartsOption;
}

export function buildAlternativeOption(
  nuclearBase: number,
  alternativeBase: number,
  firmingAdder: number,
  params: CommonChartParams & { nuclearLabel: string; alternativeLabel: string; baseLabel: string; adderLabel: string },
): EChartsOption {
  const t = chartTheme(params.theme);
  const { compact } = params;
  const categories = [params.nuclearLabel, params.alternativeLabel];
  const unit = formatUnit('EUR/MWh', params.priceYear, params.currency);
  return {
    animation: false,
    textStyle: { fontFamily: t.font, color: t.ink },
    legend: { ...legendStyle(t), top: 0, right: 0, data: [params.baseLabel, params.adderLabel] },
    tooltip: {
      ...tooltipBase(t),
      trigger: 'axis',
      axisPointer: { type: 'none' },
      formatter: (raw: unknown) => {
        const items = (Array.isArray(raw) ? raw : [raw]) as {
          seriesName?: string;
          value?: number;
          dataIndex?: number;
        }[];
        if (items.length === 0) return '';
        return `<div style="font-weight:600;margin-bottom:4px">${escapeHtml(categories[items[0]?.dataIndex ?? 0])}</div>${items
          .map(
            (item) =>
              `<div style="display:flex;justify-content:space-between;gap:12px"><span>${escapeHtml(item.seriesName ?? '')}</span><b>${escapeHtml(formatNumber(item.value ?? 0, params.locale, { maximumSignificantDigits: 3 }))} ${escapeHtml(unit)}</b></div>`,
          )
          .join('')}`;
      },
    },
    grid: { left: compact ? 110 : 140, right: 24, top: 30, bottom: 28 },
    xAxis: {
      type: 'value',
      min: 0,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        ...labelStyle(t, compact),
        formatter: (value: number) => formatAxisTick(value, params.locale),
      },
      splitLine: splitLineStyle(t),
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: categories,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: t.ink, fontSize: Math.max(10, font(t, compact)), fontFamily: t.font },
    },
    series: [
      {
        type: 'bar',
        name: params.baseLabel,
        stack: 'lcoe',
        data: [nuclearBase, alternativeBase],
        barMaxWidth: 20,
        itemStyle: { color: SERIES_COLORS[0] },
        label: {
          show: true,
          position: 'insideRight',
          color: '#ffffff',
          fontSize: 10,
          fontFamily: t.font,
          formatter: (entry: any) =>
            entry.value ? formatNumber(Number(entry.value), params.locale, { maximumSignificantDigits: 3 }) : '',
        },
      },
      {
        type: 'bar',
        name: params.adderLabel,
        stack: 'lcoe',
        data: [0, firmingAdder],
        barMaxWidth: 20,
        itemStyle: { color: SERIES_COLORS[1] },
        label: {
          show: true,
          position: 'insideRight',
          color: '#141a24',
          fontSize: 10,
          fontFamily: t.font,
          formatter: (entry: any) =>
            entry.value ? formatNumber(Number(entry.value), params.locale, { maximumSignificantDigits: 3 }) : '',
        },
      },
    ],
  } as EChartsOption;
}

/* -------------------------------------------------------------------------- */
/* Heatmaps                                                                   */
/* -------------------------------------------------------------------------- */

export function normalizeHeatmapMatrix(heatmap: HeatmapPayload): (xi: number, yi: number) => number | null {
  const { x, y, z } = heatmap;
  if (z.length === y.length && z.every((row) => row.length === x.length)) {
    return (xi, yi) => {
      const value = z[yi]?.[xi];
      return isFiniteNumber(value) ? value : null;
    };
  }
  if (z.length === x.length && z.every((row) => row.length === y.length)) {
    return (xi, yi) => {
      const value = z[xi]?.[yi];
      return isFiniteNumber(value) ? value : null;
    };
  }
  return () => null;
}

function nearestIndex(values: number[], target: number): number {
  if (values.length === 0) return 0;
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  values.forEach((value, index) => {
    const distance = Math.abs(value - target);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}

function contourPathData(
  contour: HeatmapPayload['contours'][number],
  x: number[],
  y: number[],
  api: any,
): string {
  const segments: string[] = [];
  for (const path of contour.paths) {
    let started = false;
    for (const point of path) {
      if (!Array.isArray(point) || point.length < 2) continue;
      const xi = nearestIndex(x, Number(point[0]));
      const yi = nearestIndex(y, Number(point[1]));
      const pixel = api.coord([xi, yi]);
      if (!Array.isArray(pixel) || !isFiniteNumber(pixel[0]) || !isFiniteNumber(pixel[1])) continue;
      segments.push(`${started ? 'L' : 'M'}${pixel[0].toFixed(1)} ${pixel[1].toFixed(1)}`);
      started = true;
    }
  }
  return segments.join(' ');
}

function formatHeatValue(value: number | null, locale: Locale, unit: string | null | undefined, priceYear?: number | null, currency?: string): string {
  if (!isFiniteNumber(value)) return '—';
  const formatted = formatMetricValue(value, unit, locale, priceYear, currency);
  return `${formatted.value} ${formatted.unit}`.trim();
}

export type HeatmapScale = {
  min: number;
  max: number;
  colors: string[];
  diverging: boolean;
  zero: number | null;
};

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
}

export function heatmapColor(scale: HeatmapScale, value: number): string {
  const span = scale.max - scale.min || 1;
  const t = Math.min(1, Math.max(0, (value - scale.min) / span));
  const stops = scale.colors;
  if (stops.length === 1) return stops[0];
  const position = t * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(position));
  const local = position - index;
  const from = hexToRgb(stops[index]);
  const to = hexToRgb(stops[index + 1]);
  const mixed = from.map((channel, channelIndex) =>
    Math.round(channel + (to[channelIndex] - channel) * local),
  );
  return `rgb(${mixed[0]},${mixed[1]},${mixed[2]})`;
}

export function getHeatmapScale(heatmap: HeatmapPayload, theme: Theme): HeatmapScale {
  const zAccess = normalizeHeatmapMatrix(heatmap);
  const values: number[] = [];
  heatmap.x.forEach((_, xi) => {
    heatmap.y.forEach((__, yi) => {
      const value = zAccess(xi, yi);
      if (isFiniteNumber(value)) values.push(value);
    });
  });
  let min = values.length > 0 ? Math.min(...values) : 0;
  let max = values.length > 0 ? Math.max(...values) : 1;
  if (heatmap.diverging) {
    const maxAbs = Math.max(Math.abs(min), Math.abs(max), 1e-12);
    min = -maxAbs;
    max = maxAbs;
  } else if (min === max) {
    max = min + 1;
  }
  const colors = heatmap.diverging ? divergingNpvColors(chartTheme(theme)) : VIRIDIS;
  return {
    min,
    max,
    colors,
    diverging: heatmap.diverging,
    zero: heatmap.diverging ? 0 : null,
  };
}

export function buildHeatmapOption(
  heatmap: HeatmapPayload,
  params: CommonChartParams & { currentLabel: string; xLabel?: string; yLabel?: string },
): EChartsOption {
  const t = chartTheme(params.theme);
  const { compact } = params;
  const zAccess = normalizeHeatmapMatrix(heatmap);
  const scale = getHeatmapScale(heatmap, params.theme);

  const data: { value: [number, number, number]; itemStyle: { color: string } }[] = [];
  heatmap.x.forEach((_, xi) => {
    heatmap.y.forEach((__, yi) => {
      const value = zAccess(xi, yi);
      if (isFiniteNumber(value)) {
        data.push({
          value: [xi, yi, value],
          itemStyle: { color: heatmapColor(scale, value) },
        });
      }
    });
  });

  const currentXi = nearestIndex(heatmap.x, heatmap.current.x);
  const currentYi = nearestIndex(heatmap.y, heatmap.current.y);
  const xFraction = isFractionUnit(heatmap.x_unit);
  const yFraction = isFractionUnit(heatmap.y_unit);
  const xLabels = heatmap.x.map((value) =>
    xFraction
      ? formatPercent(value, params.locale, { digits: 2 })
      : formatAxisTick(value, params.locale),
  );
  const yLabels = heatmap.y.map((value) =>
    yFraction
      ? formatPercent(value, params.locale, { digits: 2 })
      : formatAxisTick(value, params.locale),
  );
  const xUnit = formatUnit(heatmap.x_unit, params.priceYear, params.currency);
  const yUnit = formatUnit(heatmap.y_unit, params.priceYear, params.currency);
  const contourSeries = heatmap.contours.length
    ? [
        {
          type: 'custom',
          coordinateSystem: 'cartesian2d',
          xAxisIndex: 0,
          yAxisIndex: 0,
          silent: true,
          z: 10,
          data: [0],
          renderItem: (() => (_params: unknown, api: any) => ({
            type: 'group',
            children: heatmap.contours.flatMap((contour) => {
              const pathData = contourPathData(contour, heatmap.x, heatmap.y, api);
              if (!pathData) return [];
              return [
                {
                  type: 'path',
                  shape: { pathData },
                  style: {
                    stroke: t.ink,
                    fill: 'none',
                    lineWidth: compact ? 1 : 1.6,
                    opacity: 0.85,
                    lineJoin: 'round',
                  },
                },
              ];
            }),
          }))(),
        } as any,
      ]
    : [];

  return {
    animation: false,
    textStyle: { fontFamily: t.font, color: t.ink },
    visualMap: {
      show: false,
      type: 'continuous',
      min: scale.min,
      max: scale.max,
      seriesIndex: 0,
      inRange: { color: scale.colors },
    },
    tooltip: {
      ...tooltipBase(t),
      trigger: 'item',
      formatter: (raw: unknown) => {
        const entry = raw as { seriesType?: string; dataIndex?: number; data?: unknown };
        if (entry.seriesType !== 'heatmap') return '';
        const point = (entry.data ?? []) as [number, number, number];
        return `<div style="display:grid;grid-template-columns:auto auto;gap:2px 12px">
          <span>${escapeHtml(heatmap.x_label[params.locale])}</span><b style="text-align:right">${escapeHtml(xLabels[point[0]] ?? '')}</b>
          <span>${escapeHtml(heatmap.y_label[params.locale])}</span><b style="text-align:right">${escapeHtml(yLabels[point[1]] ?? '')}</b>
          <span>${escapeHtml(heatmap.title[params.locale])}</span><b style="text-align:right">${escapeHtml(formatHeatValue(point[2], params.locale, heatmap.z_unit, params.priceYear, params.currency))}</b>
        </div>`;
      },
    },
    grid: {
      left: compact ? 52 : 70,
      right: compact ? 20 : 34,
      top: compact ? 32 : 42,
      bottom: compact ? 58 : 70,
    },
    xAxis: {
      type: 'category',
      data: heatmap.x.map((_, index) => index),
      boundaryGap: true,
      axisLine: axisLineStyle(t),
      axisTick: { show: false },
      axisLabel: {
        ...labelStyle(t, compact),
        formatter: (value: number) => xLabels[Number(value)] ?? '',
        interval: 'auto',
        hideOverlap: true,
      },
      name: `${heatmap.x_label[params.locale]}${xFraction ? '' : ` · ${xUnit}`}`,
      nameLocation: 'middle',
      nameGap: compact ? 24 : 32,
      nameTextStyle: { color: t.muted, fontSize: Math.max(9, font(t, compact)), fontFamily: t.font },
      splitLine: { show: false },
    },
    yAxis: {
      type: 'category',
      data: heatmap.y.map((_, index) => index),
      axisLine: axisLineStyle(t),
      axisTick: { show: false },
      axisLabel: {
        ...labelStyle(t, compact),
        formatter: (value: number) => yLabels[Number(value)] ?? '',
      },
      name: `${heatmap.y_label[params.locale]}${yFraction ? '' : ` · ${yUnit}`}`,
      nameLocation: 'middle',
      nameGap: compact ? 38 : 50,
      nameTextStyle: { color: t.muted, fontSize: Math.max(9, font(t, compact)), fontFamily: t.font },
      splitLine: { show: false },
    },
    series: [
      {
        type: 'heatmap',
        name: heatmap.title[params.locale],
        data,
        xAxisIndex: 0,
        yAxisIndex: 0,
        progressive: 0,
        itemStyle: { borderColor: t.surface, borderWidth: 1 },
        emphasis: { itemStyle: { borderColor: t.ink, borderWidth: 1.5 } },
      },
      ...contourSeries,
      {
        type: 'scatter',
        name: params.currentLabel,
        data: [[currentXi, currentYi]],
        symbol: 'diamond',
        symbolSize: 15,
        itemStyle: { color: t.surface, borderColor: t.ink, borderWidth: 2 },
        label: {
          show: !compact,
          position: 'top',
          distance: 5,
          color: t.ink,
          fontFamily: t.font,
          fontSize: 11,
          backgroundColor: t.surface,
          padding: [2, 4],
          formatter: params.currentLabel,
        },
        z: 20,
        tooltip: { show: false },
      },
    ],
  } as unknown as EChartsOption;
}

export function comparisonTableRows(items: ComparisonItem[], locale: Locale) {
  return items.map((item) => ({
    key: item.key,
    label: item.label[locale],
    lcoe: item.lcoe_eur_mwh,
    npv: item.npv_eur_m,
    irr: item.irr,
    peak: item.peak_funding_eur_m,
    wacc: item.wacc,
    tag: item.tag,
    detail: item.detail ? item.detail[locale] : '',
  }));
}
