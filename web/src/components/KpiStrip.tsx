import { useTranslation } from 'react-i18next';
import type { Kpi } from '../api/types';
import { useCaseStore } from '../stores/useCaseStore';
import { computeDataConfidence } from '../lib/confidence';
import { formatKpi, formatPercent, formatUnit, isFiniteNumber } from '../lib/format';
import { DataConfidenceBadges } from './Badge';
import { Icon } from './Icon';

type KpiCardProps = {
  label: string;
  kpi: Kpi;
  caption?: string;
  tone?: 'default' | 'negative' | 'positive' | 'warning';
  icon?: 'arrow-down' | 'arrow-up' | 'alert-triangle';
  rangeText?: string;
  unitOverride?: string;
  secondary?: string;
};

function KpiCard({
  label,
  kpi,
  caption,
  tone = 'default',
  icon,
  rangeText,
  unitOverride,
  secondary,
}: KpiCardProps) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const defaults = useCaseStore((state) => state.defaults);
  const result = useCaseStore((state) => state.result);
  const priceYear = result?.meta.price_year ?? defaults?.price_year ?? null;
  const currency = defaults?.currency ?? 'EUR';
  const formatted = formatKpi(kpi, locale, priceYear, currency);
  const unit = unitOverride ?? formatted.unit;
  const toneClass =
    tone === 'negative' ? 'text-neg' : tone === 'positive' ? 'text-pos' : tone === 'warning' ? 'text-warn' : 'text-ink';

  return (
    <article className="hairline-card min-w-0 px-3 py-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-[0.03em] text-muted">{label}</h3>
        <span className="text-xs text-muted">{t('kpi.median')}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        {icon ? <Icon name={icon} size={14} className={`${toneClass} shrink-0`} /> : null}
        <span className={`text-xl font-semibold tabular-nums ${toneClass}`}>
          {formatted.main.value}
        </span>
        {unit ? <span className="text-xs text-muted">{unit}</span> : null}
      </div>
      {kpi.unit ? (
        <span className="sr-only">{t('kpi.unitLabel', { unit })}</span>
      ) : null}
      <p className="mt-1.5 text-xs leading-4 text-muted">
        {rangeText ?? (formatted.hasRange ? t('kpi.rangeValue', { p10: formatted.p10, p90: formatted.p90 }) : t('kpi.noRange'))}
      </p>
      {secondary ? <p className="mt-0.5 text-xs leading-4 text-muted">{secondary}</p> : null}
      {caption ? (
        <p className={`mt-1.5 flex items-start gap-1 text-xs leading-4 ${toneClass}`}>
          {icon ? <Icon name={icon} size={12} className="mt-[1px] shrink-0" /> : null}
          <span>{caption}</span>
        </p>
      ) : null}
    </article>
  );
}

export function KpiStrip() {
  const { t } = useTranslation();
  const result = useCaseStore((state) => state.result);
  const defaults = useCaseStore((state) => state.defaults);
  const locale = useCaseStore((state) => state.locale);
  if (!result) return null;

  const { kpis } = result;
  const priceYear = result.meta.price_year ?? defaults?.price_year ?? null;
  const currency = defaults?.currency ?? 'EUR';
  const confidence = computeDataConfidence(defaults, result);
  const npvMedian = isFiniteNumber(kpis.npv.median) ? kpis.npv.median : kpis.npv.p50;
  const npvNegative = isFiniteNumber(npvMedian) && npvMedian < 0;
  const pNegative = isFiniteNumber(kpis.p_npv_negative) ? kpis.p_npv_negative : null;
  const majorityNegative = pNegative !== null && pNegative > 0.5;
  const irrUndefined =
    kpis.irr.undefined_share !== undefined && isFiniteNumber(kpis.irr.undefined_share)
      ? formatPercent(kpis.irr.undefined_share, locale, { digits: 1 })
      : null;
  const peakUnit = formatUnit(kpis.peak_funding.unit, priceYear, currency);

  return (
    <section aria-label={t('kpi.sectionLabel')} className="space-y-2">
      <div className="kpi-grid">
        <KpiCard
          label={t('kpi.lcoe')}
          kpi={kpis.lcoe}
          secondary={t('kpi.conditional')}
        />
        <KpiCard
          label={t('kpi.npv')}
          kpi={kpis.npv}
          tone={npvNegative ? 'negative' : isFiniteNumber(npvMedian) ? 'positive' : 'default'}
          icon={npvNegative ? 'arrow-down' : isFiniteNumber(npvMedian) ? 'arrow-up' : undefined}
          caption={npvNegative ? t('kpi.negativeCaption') : isFiniteNumber(npvMedian) ? t('kpi.positiveCaption') : undefined}
        />
        <KpiCard
          label={t('kpi.irr')}
          kpi={kpis.irr}
          secondary={irrUndefined ? t('kpi.undefined', { share: irrUndefined }) : undefined}
        />
        <KpiCard
          label={t('kpi.peakFunding')}
          kpi={kpis.peak_funding}
          unitOverride={peakUnit}
        />
        <KpiCard
          label={t('kpi.pNpvNegative')}
          kpi={{
            median: pNegative,
            p50: pNegative,
            p10: null,
            p90: null,
            mean: null,
            unit: 'fraction',
          }}
          rangeText={t('kpi.ofSimulatedCases')}
          tone={majorityNegative ? 'warning' : 'default'}
          icon={majorityNegative ? 'alert-triangle' : undefined}
          caption={majorityNegative ? t('kpi.majorityNegative') : undefined}
          secondary={pNegative === null ? t('kpi.notAvailable') : undefined}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <DataConfidenceBadges
          lowConfidence={confidence.lowConfidence}
          smallSample={confidence.smallSample}
          share={confidence.aShare}
          sample={confidence.smallestSample}
        />
        <span>
          {t('confidence.varianceA', {
            share:
              confidence.aShare === null
                ? '—'
                : formatPercent(confidence.aShare, locale, { digits: 1 }),
          })}
        </span>
        <span>{t('confidence.referenceN', { n: confidence.referenceN ?? '—' })}</span>
        <span className="text-muted">{t('confidence.sourcesUsed')}</span>
      </div>
    </section>
  );
}
