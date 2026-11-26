import { useTranslation } from 'react-i18next';
import { useCaseStore } from '../stores/useCaseStore';
import { getLocalized } from '../lib/format';
import {
  AlternativeBarChart,
  AlternativeMetrics,
  ComparisonBars,
  ComparisonTable,
} from '../components/charts/CompareCharts';
import { Icon } from '../components/Icon';

export function CompareView() {
  const { t } = useTranslation();
  const result = useCaseStore((state) => state.result);
  const locale = useCaseStore((state) => state.locale);
  if (!result) return null;
  const comparisons = result.comparisons;
  const alt = comparisons.alternative;

  return (
    <div
      role="tabpanel"
      id="panel-compare"
      aria-labelledby="tab-compare"
      tabIndex={0}
      className="space-y-6 focus-visible:outline-none"
    >
      <div>
        <p className="max-w-[900px] text-sm leading-5 text-muted">{t('compare.intro')}</p>
        <p className="mt-1 max-w-[900px] text-xs leading-5 text-muted">{t('compare.caveat')}</p>
      </div>

      <section aria-labelledby="compare-financing-title" className="space-y-3">
        <div>
          <h2 id="compare-financing-title" className="text-xl font-semibold tracking-tight text-ink">
            {t('compare.financingTitle')}
          </h2>
          <p className="text-sm text-muted">{t('compare.financingIntro')}</p>
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <ComparisonBars items={comparisons.financing} metric="lcoe" id="chart-compare-financing-lcoe" />
          <ComparisonBars items={comparisons.financing} metric="npv" id="chart-compare-financing-npv" />
        </div>
        <ComparisonTable items={comparisons.financing} caption={t('compare.financingTitle')} />
      </section>

      <section aria-labelledby="compare-technology-title" className="space-y-3">
        <div>
          <h2 id="compare-technology-title" className="text-xl font-semibold tracking-tight text-ink">
            {t('compare.technologyTitle')}
          </h2>
          <p className="text-sm text-muted">{t('compare.technologyIntro')}</p>
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <ComparisonBars items={comparisons.technology} metric="lcoe" id="chart-compare-tech-lcoe" />
          <ComparisonBars items={comparisons.technology} metric="npv" id="chart-compare-tech-npv" />
        </div>
        <ComparisonTable items={comparisons.technology} caption={t('compare.technologyTitle')} />
      </section>

      <section aria-labelledby="compare-alternative-title" className="space-y-3">
        <div>
          <h2 id="compare-alternative-title" className="text-xl font-semibold tracking-tight text-ink">
            {t('compare.alternativeTitle')}
          </h2>
          <p className="max-w-[900px] text-sm leading-5 text-muted">{t('compare.alternativeIntro')}</p>
          <p className="mt-1 flex items-start gap-1.5 text-xs leading-5 text-warn">
            <Icon name="alert-triangle" size={13} className="mt-[3px] shrink-0" />
            {t('compare.alternativeCaveat')}
          </p>
        </div>
        <AlternativeMetrics comparison={alt} />
        <div className="grid gap-4">
          <AlternativeBarChart comparison={alt} />
        </div>
        <div className="space-y-2">
          <ComparisonTable
            items={[alt.nuclear, alt.alternative]}
            caption={t('compare.alternativeTitle')}
            dashKeys={[alt.alternative.key]}
          />
          <p className="text-xs leading-5 text-muted">{t('compare.alternativeUnmodelled')}</p>
        </div>
        <div className="hairline-card px-4 py-3 text-sm leading-5 text-muted">
          <p>
            <span className="font-medium text-ink-2">{t('compare.alternativeNote')}: </span>
            {getLocalized(alt.note, locale)}
          </p>
        </div>
      </section>
    </div>
  );
}
