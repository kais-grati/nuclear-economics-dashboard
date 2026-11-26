import type { EChartsInstance } from './echarts';
import type { Locale, RunResponse, WarningSeverity } from '../api/types';
import { formatDate, formatInteger, getLocalized, isFiniteNumber } from './format';

export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

export function rawNumber(value: number | null | undefined): string {
  if (!isFiniteNumber(value)) return '';
  return String(value);
}

export function downloadBlob(filename: string, blob: Blob): void {
  if (typeof document === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadText(
  filename: string,
  content: string,
  mime = 'text/plain;charset=utf-8',
): void {
  downloadBlob(filename, new Blob(['﻿', content], { type: mime }));
}

export function downloadCsv(filename: string, content: string, disclaimer?: string): void {
  const prefix = disclaimer ? `${escapeCsvCell(disclaimer)}\r\n` : '';
  downloadText(filename, `${prefix}${content}`, 'text/csv;charset=utf-8');
}

export function downloadJson(filename: string, data: unknown): void {
  // No BOM: the exported file must be valid JSON and loadable by the app's own
  // scenario parser.
  downloadBlob(
    filename,
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }),
  );
}

export function safeFilename(title: string, extension: string): string {
  const base = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${base || 'grafico'}.${extension}`;
}

function severityLabel(severity: WarningSeverity): string {
  if (severity === 'critical') return 'critical';
  if (severity === 'warning') return 'warning';
  return 'info';
}

export function buildResultsCsv(result: RunResponse, locale: Locale): string {
  const headers = [
    'section',
    'key',
    'label',
    'value',
    'p10',
    'p50',
    'p90',
    'mean',
    'unit',
    'extra',
  ];
  const rows: (string | number | null | undefined)[][] = [];
  const meta = result.meta;
  rows.push(['provenance', 'engine_version', 'Engine version', meta.engine_version, '', '', '', '', '', '']);
  rows.push(['provenance', 'data_version', 'Data version', meta.data_version, '', '', '', '', '', '']);
  rows.push(['provenance', 'seed', 'Seed', meta.seed, '', '', '', '', '', '']);
  rows.push(['provenance', 'n_samples', 'Samples', meta.n_samples, '', '', '', '', '', '']);
  rows.push(['provenance', 'computed_at', 'Computed at', meta.computed_at, '', '', '', '', '', '']);
  rows.push(['provenance', 'duration_ms', 'Duration (ms)', meta.duration_ms, '', '', '', '', '', '']);
  rows.push(['case', 'preset', getLocalized(result.resolved.preset_name, locale), result.case.preset, '', '', '', '', '', '']);
  rows.push(['case', 'financing', getLocalized(result.resolved.financing_name, locale), result.case.financing, '', '', '', '', '', '']);
  rows.push([
    'case',
    'price_scenario',
    getLocalized(result.resolved.price_scenario_name, locale),
    result.case.price_scenario,
    '',
    '',
    '',
    '',
    '',
    '',
  ]);
  const target = result.case.target_price_eur_mwh ?? result.resolved.target_price_eur_mwh;
  rows.push(['case', 'target_price_eur_mwh', 'Target price', target, '', '', '', '', 'EUR/MWh', '']);
  rows.push(['case', 'capacity_mwe', 'Capacity', result.resolved.capacity_mwe, '', '', '', '', 'MWe', '']);
  rows.push(['case', 'units', 'Units', result.resolved.units, '', '', '', '', 'n', '']);
  rows.push(['case', 'discount_rate', 'Discount rate (WACC)', result.resolved.discount_rate, '', '', '', '', 'share', '']);

  const kpiDefs: [string, string, RunResponse['kpis']['lcoe']][] = [
    ['lcoe', 'LCOE', result.kpis.lcoe],
    ['npv', 'NPV', result.kpis.npv],
    ['irr', 'IRR', result.kpis.irr],
    ['peak_funding', 'Peak funding', result.kpis.peak_funding],
  ];
  for (const [key, label, kpi] of kpiDefs) {
    rows.push([
      'kpi',
      key,
      label,
      rawNumber(kpi.median),
      rawNumber(kpi.p10),
      rawNumber(kpi.p50),
      rawNumber(kpi.p90),
      rawNumber(kpi.mean),
      kpi.unit,
      isFiniteNumber(kpi.undefined_share) ? `undefined_share=${kpi.undefined_share}` : '',
    ]);
  }
  rows.push([
    'kpi',
    'p_npv_negative',
    'P(NPV<0)',
    rawNumber(result.kpis.p_npv_negative),
    '',
    '',
    '',
    '',
    'share',
    '',
  ]);
  rows.push([
    'kpi',
    'abatement_cost',
    'Abatement cost',
    rawNumber(result.kpis.abatement_cost.median),
    rawNumber(result.kpis.abatement_cost.p10),
    rawNumber(result.kpis.abatement_cost.p50),
    rawNumber(result.kpis.abatement_cost.p90),
    rawNumber(result.kpis.abatement_cost.mean),
    result.kpis.abatement_cost.unit,
    getLocalized(result.kpis.abatement_cost.reference_label, locale),
  ]);

  for (const item of result.breakevens) {
    rows.push([
      'breakeven',
      item.driver,
      getLocalized(item.label, locale),
      rawNumber(item.value),
      '',
      '',
      '',
      '',
      item.unit,
      `percentile=${rawNumber(item.percentile)};status=${item.status};note=${getLocalized(item.note, locale)}`,
    ]);
  }
  for (const item of result.variance_by_tag) {
    rows.push(['variance_by_tag', item.tag, `Tag ${item.tag}`, rawNumber(item.share), '', '', '', '', 'share', '']);
  }
  for (const warning of result.warnings) {
    rows.push([
      'warning',
      warning.code,
      getLocalized(warning.message, locale),
      '',
      '',
      '',
      '',
      '',
      '',
      `severity=${severityLabel(warning.severity)}`,
    ]);
  }

  return toCsv(headers, rows);
}

export function resultsFilename(result: RunResponse, locale: Locale): string {
  const date = formatDate(result.meta.computed_at, locale).replace(/\s+/g, '-');
  return `nucleare-italia-risultati-${date}.csv`;
}

export type ChartImageOptions = {
  title: string;
  subtitle?: string;
  disclaimer?: string;
  background: string;
  ink: string;
  muted: string;
  filenameBase: string;
};

function wrapDisclaimer(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > maxChars && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

function disclaimerLayout(options: ChartImageOptions, width: number) {
  if (!options.disclaimer) return { lines: [] as string[], height: 0 };
  const maxChars = Math.max(50, Math.floor((width - 32) / 4.3));
  const lines = wrapDisclaimer(options.disclaimer, maxChars);
  return { lines, height: 8 + lines.length * 11 };
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function chartSvgMarkup(chart: EChartsInstance, options: ChartImageOptions): string {
  const host = chart.getDom();
  const source = host.querySelector('svg');
  if (!source) throw new Error('SVG renderer output not found');
  const width = Math.max(320, Math.round(chart.getWidth()));
  const height = Math.max(180, Math.round(chart.getHeight()));
  const header = options.subtitle ? 54 : 38;
  const footer = disclaimerLayout(options, width);
  const footerY = height + header + 13;
  const titleSafe = escapeXml(options.title);
  const subtitleSafe = escapeXml(options.subtitle ?? '');
  const inner = source.innerHTML;
  const disclaimer = footer.lines.length
    ? `<text x="16" y="${footerY}" font-family="Inter, system-ui, sans-serif" font-size="8" fill="${options.muted}">${footer.lines
        .map((line, index) => `<tspan x="16" dy="${index === 0 ? 0 : 11}">${escapeXml(line)}</tspan>`)
        .join('')}</text>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height + header + footer.height}" viewBox="0 0 ${width} ${height + header + footer.height}" role="img" aria-label="${titleSafe}">
  <rect width="100%" height="100%" fill="${options.background}"/>
  <text x="16" y="24" font-family="Inter, system-ui, sans-serif" font-size="14" font-weight="600" fill="${options.ink}">${titleSafe}</text>
  ${
    options.subtitle
      ? `<text x="16" y="42" font-family="Inter, system-ui, sans-serif" font-size="11" fill="${options.muted}">${subtitleSafe}</text>`
      : ''
  }
  <g transform="translate(0 ${header})">${inner}</g>
  ${disclaimer}
</svg>`;
}

export async function exportChartImage(
  chart: EChartsInstance,
  format: 'png' | 'svg',
  options: ChartImageOptions,
): Promise<void> {
  const svg = chartSvgMarkup(chart, options);
  const filename = safeFilename(options.filenameBase, format);
  if (format === 'svg') {
    downloadBlob(filename, new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    return;
  }

  const width = Math.round(chart.getWidth()) || 800;
  const height = Math.round(chart.getHeight()) || 360;
  const header = options.subtitle ? 54 : 38;
  const footer = disclaimerLayout(options, width);
  const totalHeight = height + header + footer.height;
  const scale = Math.min(2, 2400 / width);
  const blobUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    image.decoding = 'sync';
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Could not rasterise chart'));
      image.src = blobUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(totalHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas context unavailable');
    context.scale(scale, scale);
    context.fillStyle = options.background;
    context.fillRect(0, 0, width, totalHeight);
    context.drawImage(image, 0, 0, width, totalHeight);
    const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!pngBlob) throw new Error('PNG encoding failed');
    downloadBlob(filename, pngBlob);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export async function copyToClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  throw new Error('Clipboard unavailable');
}

export function printPage(): void {
  window.print();
}

export function csvFilenameForChart(title: string): string {
  return safeFilename(title, 'csv');
}

export function formatCount(value: number, locale: Locale): string {
  return formatInteger(value, locale);
}
