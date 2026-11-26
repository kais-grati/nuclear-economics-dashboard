import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { DistributionPayload, Kpi } from '../api/types';
import { useCaseStore } from '../stores/useCaseStore';
import {
  buildCumulativeCashflowOption,
  buildDistributionOption,
  type CashflowLabels,
  type DistributionLabels,
} from '../lib/chartOptions';
import { computeDataConfidence } from '../lib/confidence';
import {
  formatDate,
  formatInteger,
  formatKpi,
  formatNumber,
  formatPercent,
  formatPercentAuto,
  formatPercentile,
  formatUnit,
  getLocalized,
  isFiniteNumber,
  isFractionUnit,
} from '../lib/format';
import { EChart } from '../components/EChart';
import { Icon } from '../components/Icon';

function PrintDistribution({
  payload,
  kpi,
  title,
}: {
  payload: DistributionPayload;
  kpi: Kpi;
  title: string;
}) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const defaults = useCaseStore((state) => state.defaults);
  const result = useCaseStore((state) => state.result);
  const priceYear = result?.meta.price_year ?? defaults?.price_year ?? null;
  const currency = defaults?.currency ?? 'EUR';
  const unit = formatUnit(payload.unit || kpi.unit, priceYear, currency);
  const labels: DistributionLabels = {
    frequency: t('overview.frequency'),
    cumulative: t('overview.cumulative'),
    target: t('overview.targetLine'),
    zero: t('overview.zeroLine'),
    p10: 'P10',
    p50: 'P50',
    p90: 'P90',
  };
  const option = useMemo(
    () =>
      buildDistributionOption(payload, {
        theme: 'light',
        locale,
        priceYear,
        currency,
        compact: true,
        labels,
      }),
    [payload, locale, priceYear, currency],
  );
  return (
    <div className="print-no-break">
      <div className="mb-0.5 flex items-baseline justify-between">
        <h3 className="text-[11px] font-semibold text-ink">{title}</h3>
        <span className="text-[9px] text-muted">{unit}</span>
      </div>
      <EChart option={option} height={118} ariaLabel={`${title}. ${unit}`} />
      <p className="mt-0.5 text-[8px] text-muted">
        P10 {formatNumber(payload.markers?.p10, locale, { maximumSignificantDigits: 3 })} · P50{' '}
        {formatNumber(payload.markers?.p50, locale, { maximumSignificantDigits: 3 })} · P90{' '}
        {formatNumber(payload.markers?.p90, locale, { maximumSignificantDigits: 3 })}
      </p>
    </div>
  );
}

function PrintCumulative() {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const result = useCaseStore((state) => state.result);
  const defaults = useCaseStore((state) => state.defaults);
  if (!result) return null;
  const payload = result.cashflow;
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
  const option = buildCumulativeCashflowOption(payload, {
    theme: 'light',
    locale,
    priceYear: result.meta.price_year ?? defaults?.price_year ?? null,
    currency: defaults?.currency ?? 'EUR',
    compact: true,
    labels,
    hidePeakLabel: true,
  });
  const unit = formatUnit(payload.y_unit, result.meta.price_year ?? defaults?.price_year, defaults?.currency ?? 'EUR');
  return (
    <div className="print-no-break">
      <div className="mb-0.5 flex items-baseline justify-between">
        <h3 className="text-[11px] font-semibold text-ink">{t('print.chartCash')}</h3>
        <span className="text-[9px] text-muted">{unit}</span>
      </div>
      <EChart option={option} height={95} ariaLabel={`${t('print.chartCash')}. ${unit}`} />
    </div>
  );
}

export function PrintSummary() {
  const { t } = useTranslation();
  const result = useCaseStore((state) => state.result);
  const defaults = useCaseStore((state) => state.defaults);
  const locale = useCaseStore((state) => state.locale);
  const targetPrice = useCaseStore((state) => state.targetPrice);
  const overrides = useCaseStore((state) => state.overrides);
  if (!result) return null;

  const priceYear = result.meta.price_year ?? defaults?.price_year ?? null;
  const currency = defaults?.currency ?? 'EUR';
  const confidence = computeDataConfidence(defaults, result);
  const kpiItems: { key: string; label: string; kpi: Kpi | null; probability?: number }[] = [
    { key: 'lcoe', label: t('kpi.lcoe'), kpi: result.kpis.lcoe },
    { key: 'npv', label: t('kpi.npv'), kpi: result.kpis.npv },
    { key: 'irr', label: t('kpi.irr'), kpi: result.kpis.irr },
    { key: 'peak', label: t('kpi.peakFunding'), kpi: result.kpis.peak_funding },
    { key: 'pnpv', label: t('kpi.pNpvNegative'), kpi: null, probability: result.kpis.p_npv_negative },
  ];
  const caseTarget = targetPrice ?? result.resolved.target_price_eur_mwh;

  return (
    <div className="print-only" aria-hidden="true">
      <div className="print-sheet p-5">
        <header className="flex items-start justify-between gap-4 border-b border-line pb-2">
          <div>
            <p className="text-[13px] font-semibold text-ink">Nucleare / Italia</p>
            <h1 className="text-[18px] font-semibold leading-6 text-ink">{t('print.title')}</h1>
            <p className="text-[9px] text-muted">{t('print.subtitle')}</p>
          </div>
          <p className="max-w-[460px] text-[9px] leading-[13px] text-muted">
            {t('print.generated')}: {formatDate(new Date().toISOString(), locale, { withTime: true })}
          </p>
        </header>

        <div className="mt-2 flex items-start gap-2 rounded border border-warn-border bg-warn-soft px-2 py-1.5 text-warn">
          <Icon name="alert-triangle" size={12} className="mt-[1px] shrink-0" />
          <p className="text-[9px] font-medium leading-[13px]">{t('banner.text')}</p>
        </div>

        <section className="mt-2 grid grid-cols-[1fr_1fr] gap-3" aria-label={t('print.case')}>
          <div>
            <h2 className="text-[10px] font-semibold uppercase tracking-wide text-muted">{t('print.case')}</h2>
            <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[9px] leading-[13px]">
              <div>
                <dt className="inline text-muted">{t('print.preset')}: </dt>
                <dd className="inline text-ink">{getLocalized(result.resolved.preset_name, locale)}</dd>
              </div>
              <div>
                <dt className="inline text-muted">{t('print.financing')}: </dt>
                <dd className="inline text-ink">{getLocalized(result.resolved.financing_name, locale)}</dd>
              </div>
              <div>
                <dt className="inline text-muted">{t('print.priceScenario')}: </dt>
                <dd className="inline text-ink">{getLocalized(result.resolved.price_scenario_name, locale)}</dd>
              </div>
              <div>
                <dt className="inline text-muted">{t('print.targetPrice')}: </dt>
                <dd className="inline text-ink">
                  {formatNumber(caseTarget, locale, { maximumSignificantDigits: 3 })}{' '}
                  {formatUnit('EUR/MWh', priceYear, currency)}
                </dd>
              </div>
              <div>
                <dt className="inline text-muted">{t('print.overrides')}: </dt>
                <dd className="inline text-ink">{formatInteger(Object.keys(overrides).length, locale)}</dd>
              </div>
              <div>
                <dt className="inline text-muted">{t('print.seed')}: </dt>
                <dd className="inline text-ink">{formatInteger(result.meta.seed, locale)}</dd>
              </div>
              <div>
                <dt className="inline text-muted">{t('print.samples')}: </dt>
                <dd className="inline text-ink">{formatInteger(result.meta.n_samples, locale)}</dd>
              </div>
            </dl>
          </div>
          <div>
            <h2 className="text-[10px] font-semibold uppercase tracking-wide text-muted">{t('print.versions')}</h2>
            <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[9px] leading-[13px]">
              <div>
                <dt className="inline text-muted">{t('print.engine')}: </dt>
                <dd className="inline text-ink">{result.meta.engine_version}</dd>
              </div>
              <div>
                <dt className="inline text-muted">{t('print.data')}: </dt>
                <dd className="inline text-ink">{result.meta.data_version}</dd>
              </div>
              <div>
                <dt className="inline text-muted">{t('print.confidence')}: </dt>
                <dd className="inline text-ink">
                  {t('print.varianceA')} {confidence.aShare === null ? '—' : formatPercent(confidence.aShare, locale, { digits: 1 })}
                </dd>
              </div>
              <div>
                <dt className="inline text-muted">{t('print.referenceN')}: </dt>
                <dd className="inline text-ink">
                  {confidence.referenceN === null ? '—' : formatInteger(confidence.referenceN, locale)}
                </dd>
              </div>
              <div>
                <dt className="sr-only">{t('print.lowConfidence')}</dt>
                <dd className="inline text-ink">
                  {confidence.lowConfidence ? t('print.lowConfidence') : ''}
                  {confidence.lowConfidence && confidence.smallSample ? ' · ' : ''}
                  {confidence.smallSample ? t('print.smallSample') : ''}
                </dd>
              </div>
              <div>
                <dt className="inline text-muted">{t('print.warnings')}: </dt>
                <dd className="inline text-ink">{formatInteger(result.warnings.length, locale)}</dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="mt-2" aria-label={t('print.kpis')}>
          <h2 className="text-[10px] font-semibold uppercase tracking-wide text-muted">{t('print.kpis')}</h2>
          <table className="mt-1 w-full border-collapse text-[9px] leading-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-muted">
                <th scope="col" className="py-0.5 pr-2 font-semibold">KPI</th>
                <th scope="col" className="py-0.5 pr-2 text-right font-semibold">{t('kpi.median')}</th>
                <th scope="col" className="py-0.5 pr-2 text-right font-semibold">P10–P90</th>
              </tr>
            </thead>
            <tbody>
              {kpiItems.map((item) => {
                if (item.probability !== undefined) {
                  return (
                    <tr key={item.key} className="border-b border-line">
                      <td className="py-0.5 pr-2 text-ink">{item.label}</td>
                      <td className="py-0.5 pr-2 text-right tabular-nums text-ink">
                        {formatPercent(item.probability, locale, { digits: 1 })}
                      </td>
                      <td className="py-0.5 pr-2 text-right text-muted">{t('kpi.ofSimulatedCases')}</td>
                    </tr>
                  );
                }
                if (!item.kpi) return null;
                const formatted = formatKpi(item.kpi, locale, priceYear, currency);
                return (
                  <tr key={item.key} className="border-b border-line">
                    <td className="py-0.5 pr-2 text-ink">{item.label}</td>
                    <td className="py-0.5 pr-2 text-right tabular-nums text-ink">
                      {formatted.main.value} {formatted.unit}
                    </td>
                    <td className="py-0.5 pr-2 text-right tabular-nums text-muted">
                      {formatted.hasRange
                        ? `${formatted.p10} – ${formatted.p90}${
                            formatted.unit === '%' ? '' : ` ${formatted.unit}`
                          }`
                        : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <section className="mt-2 grid grid-cols-2 gap-3" aria-label={t('print.charts')}>
          <PrintDistribution
            payload={result.distributions.lcoe}
            kpi={result.kpis.lcoe}
            title={t('print.chartLcoe')}
          />
          <PrintDistribution
            payload={result.distributions.npv}
            kpi={result.kpis.npv}
            title={t('print.chartNpv')}
          />
        </section>
        <div className="mt-1">
          <PrintCumulative />
        </div>

        <section className="mt-2" aria-label={t('print.breakEvens')}>
          <h2 className="text-[10px] font-semibold uppercase tracking-wide text-muted">{t('print.breakEvens')}</h2>
          <table className="mt-1 w-full border-collapse text-[9px] leading-[12px]">
            <thead>
              <tr className="border-b border-line text-left text-muted">
                <th scope="col" className="py-0.5 pr-2 font-semibold">{t('print.driver')}</th>
                <th scope="col" className="py-0.5 pr-2 text-right font-semibold">{t('print.limit')}</th>
                <th scope="col" className="py-0.5 pr-2 text-right font-semibold">{t('print.percentile')}</th>
                <th scope="col" className="py-0.5 text-left font-semibold">{t('print.status')}</th>
              </tr>
            </thead>
            <tbody>
              {result.breakevens.map((item) => {
                const percentLike = item.unit.includes('%') || isFractionUnit(item.unit);
                const value = isFiniteNumber(item.value)
                  ? percentLike
                    ? formatPercentAuto(item.value, locale)
                    : `${formatNumber(item.value, locale, { maximumSignificantDigits: 3 })} ${formatUnit(item.unit, priceYear, currency)}`
                  : '—';
                return (
                  <tr key={item.driver} className="border-b border-line">
                    <td className="py-0.5 pr-2 text-ink">{getLocalized(item.label, locale)}</td>
                    <td className="py-0.5 pr-2 text-right tabular-nums text-ink">{value}</td>
                    <td className="py-0.5 pr-2 text-right text-muted">
                      {formatPercentile(item.percentile, locale) ?? '—'}
                    </td>
                    <td className="py-0.5 text-left text-muted">
                      {item.status === 'solved'
                        ? t('badges.solved')
                        : item.status === 'not_solvable'
                          ? t('badges.notSolvable')
                          : t('badges.notApplicable')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <footer className="mt-2 border-t border-line pt-1.5 text-[8px] leading-[11px] text-muted">
          <p>{t('print.disclaimer')}</p>
          <p>{t('footer.notForecast')}</p>
        </footer>
      </div>
    </div>
  );
}
