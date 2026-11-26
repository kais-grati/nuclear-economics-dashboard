import { useTranslation } from 'react-i18next';
import { useCaseStore } from '../stores/useCaseStore';
import { computeDataConfidence } from '../lib/confidence';
import { formatPercent } from '../lib/format';
import { DataConfidenceBadges } from '../components/Badge';
import { Icon } from '../components/Icon';
import { HeatmapGrid } from '../components/charts/HeatmapChart';
import { TornadoChart } from '../components/charts/TornadoChart';
import { SobolChart, VarianceByTag } from '../components/charts/VarianceAndSobol';

export function RiskView() {
  const { t } = useTranslation();
  const result = useCaseStore((state) => state.result);
  const defaults = useCaseStore((state) => state.defaults);
  const locale = useCaseStore((state) => state.locale);
  if (!result) return null;
  const confidence = computeDataConfidence(defaults, result);

  return (
    <div
      role="tabpanel"
      id="panel-risk"
      aria-labelledby="tab-risk"
      tabIndex={0}
      className="space-y-5 focus-visible:outline-none"
    >
      <p className="max-w-[900px] text-sm leading-5 text-muted">{t('risk.intro')}</p>
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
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
        {confidence.lowConfidence ? (
          <span className="inline-flex items-center gap-1 text-warn">
            <Icon name="alert-triangle" size={12} />
            {t('risk.aShareWarning')}
          </span>
        ) : null}
      </div>

      <section aria-labelledby="risk-tornado-title" className="space-y-2">
        <h2 id="risk-tornado-title" className="text-xl font-semibold tracking-tight text-ink">
          {t('risk.tornadoTitle')}
        </h2>
        <TornadoChart tornado={result.tornado} />
      </section>

      <section aria-labelledby="risk-heatmap-title" className="space-y-2">
        <h2 id="risk-heatmap-title" className="text-xl font-semibold tracking-tight text-ink">
          {t('risk.heatmapsTitle')}
        </h2>
        <p className="max-w-[1000px] text-sm leading-5 text-muted">{t('risk.heatmapsIntro')}</p>
        <HeatmapGrid heatmaps={result.heatmaps} />
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="hairline-card p-4" aria-labelledby="risk-variance-title">
          <h2 id="risk-variance-title" className="text-base font-semibold text-ink">
            {t('risk.varianceTitle')}
          </h2>
          <div className="mt-3">
            <VarianceByTag shares={result.variance_by_tag} />
          </div>
        </section>
        {result.sobol.length > 0 ? <SobolChart sobol={result.sobol} /> : null}
      </div>
      {result.sobol.length === 0 ? <p className="text-sm text-muted">{t('risk.noSobol')}</p> : null}
    </div>
  );
}
