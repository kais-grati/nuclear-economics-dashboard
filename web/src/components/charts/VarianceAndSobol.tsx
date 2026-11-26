import { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { SobolItem, TagShare } from '../../api/types';
import { useCaseStore } from '../../stores/useCaseStore';
import { buildSobolOption } from '../../lib/chartOptions';
import { TAG_COLORS } from '../../lib/chartTheme';
import {
  formatPercent,
  formatPercentAuto,
  getLocalized,
  isFiniteNumber,
} from '../../lib/format';
import { toCsv } from '../../lib/export';
import type { EChartsInstance } from '../../lib/echarts';
import { EChart } from '../EChart';
import { ChartCard } from '../ChartCard';
import type { TableSpec } from '../DataTable';
import { TagBadge } from '../Badge';
import { Icon } from '../Icon';

const TAGS = ['M', 'R', 'A'] as const;

function asFraction(value: number): number {
  if (!isFiniteNumber(value)) return 0;
  return Math.abs(value) <= 1.5 ? value : value / 100;
}

export function VarianceByTag({ shares }: { shares: TagShare[] }) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  if (shares.length === 0) {
    return <p className="text-sm text-muted">{t('risk.varianceEmpty')}</p>;
  }
  const shareByTag = new Map(shares.map((item) => [item.tag, asFraction(item.share)]));
  const values = TAGS.map((tag) => ({ tag, share: shareByTag.get(tag) ?? 0 }));
  const aShare = values.find((value) => value.tag === 'A')?.share ?? 0;
  const descriptions = values.map(
    (entry) => `${entry.tag}: ${formatPercent(entry.share, locale, { digits: 1 })}`,
  );
  const labelColor = (tag: (typeof TAGS)[number]) => (tag === 'M' ? '#ffffff' : '#10161f');

  return (
    <div>
      <div
        className="flex h-[22px] w-full overflow-hidden rounded-sm bg-surface-3"
        role="img"
        aria-label={`${t('risk.varianceTitle')}: ${descriptions.join(', ')}`}
      >
        {values.map((entry, index) =>
          entry.share > 0 ? (
            <div
              key={entry.tag}
              className="flex min-w-0 items-center justify-center gap-1 overflow-hidden text-[11px] font-semibold first:rounded-l-sm last:rounded-r-sm"
              style={{
                flexGrow: entry.share,
                flexBasis: 0,
                background: TAG_COLORS[entry.tag],
                color: labelColor(entry.tag),
                marginRight: index < values.length - 1 ? 2 : 0,
              }}
              aria-hidden="true"
            >
              <span>{entry.tag}</span>
              {entry.share >= 0.14 ? <span>{formatPercent(entry.share, locale, { digits: 0 })}</span> : null}
            </div>
          ) : null,
        )}
      </div>
      <dl className="mt-3 space-y-1.5">
        {values.map((entry) => (
          <div key={entry.tag} className="flex items-center justify-between gap-3">
            <dt className="flex items-center gap-1.5">
              <TagBadge tag={entry.tag} />
              <span className="text-sm text-ink">{t(`tags.${entry.tag}.long`)}</span>
            </dt>
            <dd className="tabular-nums text-sm text-ink">
              {formatPercent(entry.share, locale, { digits: 1 })}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-muted">{t('risk.varianceIntro')}</p>
      {aShare > 0.5 ? (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-warn">
          <Icon name="alert-triangle" size={13} className="mt-[1px] shrink-0" />
          {t('risk.aShareWarning')}
        </p>
      ) : null}
    </div>
  );
}

export function SobolChart({ sobol }: { sobol: SobolItem[] }) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const theme = useCaseStore((state) => state.theme);
  const defaults = useCaseStore((state) => state.defaults);
  const result = useCaseStore((state) => state.result);
  const chartRef = useRef<EChartsInstance | null>(null);
  const priceYear = result?.meta.price_year ?? defaults?.price_year ?? null;
  const sorted = useMemo(
    () => [...sobol].sort((a, b) => b.total_order - a.total_order),
    [sobol],
  );
  const option = useMemo(
    () =>
      buildSobolOption(sorted, {
        theme,
        locale,
        priceYear,
        firstLabel: t('risk.sobolFirst'),
        totalLabel: t('risk.sobolTotal'),
        labels: {},
      }),
    [sorted, theme, locale, priceYear],
  );
  if (sobol.length === 0) return null;

  const table: TableSpec = {
    caption: `${t('risk.sobolTitle')} — ${t('tags.varianceShare')}`,
    columns: [
      { key: 'input', label: t('risk.sobolIndex'), align: 'left' },
      { key: 'first', label: t('risk.sobolFirst'), align: 'right' },
      { key: 'total', label: t('risk.sobolTotal'), align: 'right' },
      { key: 'tag', label: t('source.tag'), align: 'left' },
    ],
    rows: sorted.map((item) => ({
      input: getLocalized(item.label, locale),
      first: formatPercentAuto(item.first_order, locale),
      total: formatPercentAuto(item.total_order, locale),
      tag: <TagBadge tag={item.tag} />,
    })),
  };
  const csv = toCsv(
    ['key', 'label_it', 'label_en', 'first_order', 'total_order', 'tag'],
    sorted.map((item) => [
      item.key,
      item.label.it,
      item.label.en,
      item.first_order,
      item.total_order,
      item.tag,
    ]),
  );
  const ariaLabel = `${t('risk.sobolTitle')}. ${t('risk.sobolSubtitle')} ${sorted
    .map((item) => `${item.label[locale]}: ${formatPercentAuto(item.total_order, locale)}`)
    .join('; ')}`;
  const height = Math.max(240, sorted.length * 38 + 90);

  return (
    <ChartCard
      title={t('risk.sobolTitle')}
      subtitle={t('risk.sobolSubtitle')}
      unit="%"
      chartRef={chartRef}
      table={table}
      csv={csv}
      exportBase={t('risk.sobolTitle')}
    >
      <EChart option={option} height={height} ariaLabel={ariaLabel} chartRef={chartRef} />
      <p className="mt-1 px-1 text-[11px] leading-4 text-muted">
        {t('risk.sobolApprox')}
      </p>
    </ChartCard>
  );
}
