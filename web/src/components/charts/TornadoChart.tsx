import { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { TornadoItem } from '../../api/types';
import { useCaseStore } from '../../stores/useCaseStore';
import { buildTornadoOption, groupTornadoByUnit } from '../../lib/chartOptions';
import { formatNumber, formatUnit, isFiniteNumber } from '../../lib/format';
import { toCsv } from '../../lib/export';
import type { EChartsInstance } from '../../lib/echarts';
import { EChart } from '../EChart';
import { ChartCard } from '../ChartCard';
import type { TableSpec } from '../DataTable';
import { TagBadge } from '../Badge';

function TornadoGroupChart({ unit, items }: { unit: string; items: TornadoItem[] }) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const theme = useCaseStore((state) => state.theme);
  const defaults = useCaseStore((state) => state.defaults);
  const result = useCaseStore((state) => state.result);
  const chartRef = useRef<EChartsInstance | null>(null);
  const priceYear = result?.meta.price_year ?? defaults?.price_year ?? null;
  const currency = defaults?.currency ?? 'EUR';
  const displayUnit = formatUnit(unit, priceYear, currency);
  const sorted = useMemo(
    () => [...items].sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact)),
    [items],
  );
  const labels = {
    impact: t('risk.impact'),
  };
  const option = useMemo(
    () =>
      buildTornadoOption(sorted, {
        theme,
        locale,
        priceYear,
        currency,
        baseLabel: t('risk.tornadoBase'),
        rangeLabel: t('risk.tornadoRange'),
        lowLabel: t('risk.low'),
        highLabel: t('risk.high'),
        impactLabel: t('risk.impact'),
        labels,
      }),
    [sorted, theme, locale, priceYear, currency, labels.impact],
  );
  const number = (value: number | null | undefined) =>
    isFiniteNumber(value) ? formatNumber(value, locale, { maximumSignificantDigits: 3 }) : '—';
  const table: TableSpec = {
    caption: `${t('risk.tornadoTitle')} — ${displayUnit}`,
    columns: [
      { key: 'input', label: t('risk.input'), align: 'left' },
      { key: 'low', label: t('risk.low'), align: 'right' },
      { key: 'base', label: t('risk.base'), align: 'right' },
      { key: 'high', label: t('risk.high'), align: 'right' },
      { key: 'impact', label: t('risk.impact'), align: 'right' },
      { key: 'tag', label: t('source.tag'), align: 'left' },
    ],
    rows: sorted.map((item) => ({
      input: item.label[locale],
      low: number(Math.min(item.low, item.high)),
      base: number(item.base),
      high: number(Math.max(item.low, item.high)),
      impact: number(item.impact),
      tag: <TagBadge tag={item.tag} />,
    })),
  };
  const csv = toCsv(
    ['key', 'label_it', 'label_en', 'low', 'base', 'high', 'impact', 'tag', 'unit'],
    sorted.map((item) => [
      item.key,
      item.label.it,
      item.label.en,
      Math.min(item.low, item.high),
      item.base,
      Math.max(item.low, item.high),
      item.impact,
      item.tag,
      item.unit,
    ]),
  );
  const height = Math.max(240, sorted.length * 32 + 78);
  const ariaLabel = `${t('risk.tornadoTitle')}. ${displayUnit}. ${t('risk.tornadoSubtitle', { unit: displayUnit })}`;
  const title =
    items.length > 0
      ? `${t('risk.tornadoTitle')} — ${displayUnit}`
      : t('risk.tornadoTitle');

  return (
    <ChartCard
      title={title}
      subtitle={t('risk.tornadoSubtitle', { unit: displayUnit })}
      chartRef={chartRef}
      table={table}
      csv={csv}
      exportBase={`${t('risk.tornadoTitle')}-${displayUnit}`}
    >
      <EChart option={option} height={height} ariaLabel={ariaLabel} chartRef={chartRef} />
    </ChartCard>
  );
}

export function TornadoChart({ tornado }: { tornado: TornadoItem[] }) {
  const { t } = useTranslation();
  const groups = useMemo(() => groupTornadoByUnit(tornado), [tornado]);
  if (tornado.length === 0) {
    return <p className="text-sm text-muted">{t('risk.noTornado')}</p>;
  }
  return (
    <div className={groups.length === 1 ? 'grid gap-4' : 'grid gap-4 xl:grid-cols-2'}>
      {groups.map((group) => (
        <TornadoGroupChart key={group.unit} unit={group.unit} items={group.items} />
      ))}
    </div>
  );
}
