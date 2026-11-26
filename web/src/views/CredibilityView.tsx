import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  BacktestProject,
  BacktestResponse,
  SourceRecord,
  SourcesResponse,
} from '../api/types';
import { useCaseStore } from '../stores/useCaseStore';
import { useBacktest, useSources } from '../hooks/useCredibilityData';
import { computeDataConfidence } from '../lib/confidence';
import { asFractionPercent } from '../lib/percent';
import {
  clamp,
  formatDate,
  formatInteger,
  formatNumber,
  formatPercent,
  formatPercentAuto,
  formatPercentile,
  getLocalized,
  truncate,
} from '../lib/format';
import { DataTable, type TableSpec } from '../components/DataTable';
import { sourceFieldLabel } from '../lib/sourceLabels';
import { SeverityBadge, TagBadge } from '../components/Badge';
import { ErrorState } from '../components/ErrorState';
import { Icon } from '../components/Icon';
import { VarianceByTag } from '../components/charts/VarianceAndSobol';

function warningTitle(code: string, t: (key: string) => string): string {
  if (code.startsWith('technology')) return t('credibility.warningTechnology');
  if (code.includes('scope')) return t('credibility.warningScope');
  if (code.includes('sample') || code.includes('reference')) return t('credibility.warningSample');
  return t('credibility.warningGeneric');
}

function SourceTitleCell({ source }: { source: SourceRecord }) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const compact = truncate(source.title, 96);
  return (
    <details className="group max-w-[320px]">
      <summary className="cursor-pointer list-none" title={source.title}>
        <span className="line-clamp-2 font-medium text-ink">{compact}</span>
        <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-muted">
          {t('credibility.fullSource')}
          <Icon name="chevron-right" size={10} className="transition-transform group-open:rotate-90" />
        </span>
      </summary>
      <div className="mt-1 space-y-1 whitespace-normal rounded border border-line bg-surface-2 p-2 text-[11px] leading-4 text-ink-2">
        <p className="font-medium text-ink">{source.title}</p>
        <p>
          {source.publisher} · {formatDate(source.date, locale)}
        </p>
        {source.url ? (
          <a
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="muted-link break-all"
            aria-label={`${t('credibility.openSource', { title: source.title })} (${t('a11y.opensNewTab')})`}
          >
            {source.url}
          </a>
        ) : null}
      </div>
    </details>
  );
}

function SourceTable({ data }: { data: SourcesResponse }) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const table: TableSpec = {
    caption: t('credibility.sourcesTitle'),
    columns: [
      { key: 'title', label: t('credibility.sourceTitle'), align: 'left' },
      { key: 'publisher', label: t('credibility.publisher'), align: 'left' },
      { key: 'date', label: t('credibility.date'), align: 'right' },
      { key: 'used_by', label: t('credibility.usedBy'), align: 'left' },
      { key: 'tags', label: t('credibility.tags'), align: 'left' },
      { key: 'url', label: t('credibility.url'), align: 'left' },
    ],
    rows: data.sources.map((source: SourceRecord) => ({
      title: <SourceTitleCell source={source} />,
      publisher: <span className="line-clamp-2 max-w-[160px]">{source.publisher}</span>,
      date: formatDate(source.date, locale),
      used_by: (
        <span className="flex max-w-[260px] flex-wrap gap-1">
          {source.used_by.length > 0
            ? source.used_by.map((key) => (
                <span
                  key={key}
                  className="rounded bg-surface-2 px-1 py-0.5 text-[11px] text-ink-2"
                  title={key}
                >
                  {sourceFieldLabel(key, locale)}
                </span>
              ))
            : '—'}
        </span>
      ),
      tags: (
        <span className="flex gap-1">
          {source.tags.length > 0 ? source.tags.map((tag) => <TagBadge key={tag} tag={tag} />) : '—'}
        </span>
      ),
      url: source.url ? (
        <a
          href={source.url}
          target="_blank"
          rel="noopener noreferrer"
          className="muted-link inline-flex max-w-[200px] items-center gap-1"
          aria-label={`${t('credibility.openSource', { title: source.title })} (${t('a11y.opensNewTab')})`}
          title={source.url}
        >
          <span className="truncate">{source.url.replace(/^https?:\/\//, '')}</span>
          <Icon name="external-link" size={11} className="shrink-0" />
        </a>
      ) : (
        '—'
      ),
    })),
    emptyLabel: t('credibility.noSources'),
  };
  return (
    <div className="space-y-1.5">
      <DataTable table={table} maxHeight={460} minWidth={920} />
      <p className="text-[11px] text-muted">
        {data.sources.length} · {t('credibility.sourcesShown')}
      </p>
    </div>
  );
}

function TailBadge({ project }: { project: BacktestProject }) {
  const { t } = useTranslation();
  const costPct = asFractionPercent(project.cost_percentile) ?? 0;
  const durationPct = asFractionPercent(project.duration_percentile) ?? 0;
  const costTail = costPct >= 90;
  const durationTail = durationPct >= 90;
  let label: string | null = null;
  if (costTail && durationTail) label = t('badges.bothTail');
  else if (costTail) label = t('badges.costTail');
  else if (durationTail) label = t('badges.durationTail');
  else if (project.in_tail) label = t('badges.tail');
  if (!label) return <span className="text-muted">—</span>;
  return (
    <span className="inline-flex items-center gap-1 text-warn">
      <Icon name="alert-triangle" size={12} />
      {label}
    </span>
  );
}

function BacktestProjectTable({
  projects,
  caption,
  compact = false,
}: {
  projects: BacktestProject[];
  caption: string;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const columns = compact
    ? [
        { key: 'name', label: t('credibility.project'), align: 'left' as const },
        { key: 'actual_cost_eur_kw', label: t('credibility.actualCost'), align: 'right' as const },
        { key: 'predicted_cost_p50', label: t('credibility.predictedCost'), align: 'right' as const },
        { key: 'cost_percentile', label: t('credibility.costPercentile'), align: 'right' as const },
        { key: 'actual_duration_years', label: t('credibility.actualDuration'), align: 'right' as const },
        { key: 'duration_percentile', label: t('credibility.durationPercentile'), align: 'right' as const },
        { key: 'tail', label: t('badges.tail'), align: 'left' as const },
      ]
    : [
        { key: 'name', label: t('credibility.project'), align: 'left' as const },
        { key: 'actual_cost_eur_kw', label: t('credibility.actualCost'), align: 'right' as const },
        { key: 'predicted_cost_p50', label: t('credibility.predictedCost'), align: 'right' as const },
        { key: 'cost_percentile', label: t('credibility.costPercentile'), align: 'right' as const },
        { key: 'actual_duration_years', label: t('credibility.actualDuration'), align: 'right' as const },
        { key: 'predicted_duration_p50', label: t('credibility.predictedDuration'), align: 'right' as const },
        { key: 'duration_percentile', label: t('credibility.durationPercentile'), align: 'right' as const },
        { key: 'tail', label: t('badges.tail'), align: 'left' as const },
      ];
  const table: TableSpec = {
    caption,
    columns,
    rows: projects.map((project) => {
      const row: Record<string, string | ReactNode> = {
        name: (
          <div className="min-w-[190px]">
            <span className="font-medium text-ink">{project.name}</span>
            <span className="block text-[11px] text-muted">
              {project.country} · {project.reactor_type} · {project.quality_flag.replace(/_/g, ' ')}
            </span>
          </div>
        ),
        actual_cost_eur_kw: formatNumber(project.actual_cost_eur_kw, locale, { maximumSignificantDigits: 3 }),
        predicted_cost_p50: formatNumber(project.predicted_cost_p50, locale, { maximumSignificantDigits: 3 }),
        cost_percentile: formatPercentile(project.cost_percentile, locale) ?? '—',
        actual_duration_years: formatNumber(project.actual_duration_years, locale, { maximumSignificantDigits: 3 }),
        predicted_duration_p50: formatNumber(project.predicted_duration_p50, locale, { maximumSignificantDigits: 3 }),
        duration_percentile: formatPercentile(project.duration_percentile, locale) ?? '—',
        tail: <TailBadge project={project} />,
      };
      return row;
    }),
    emptyLabel: t('credibility.noBacktest'),
  };
  return <DataTable table={table} maxHeight={compact ? 300 : 520} minWidth={compact ? 720 : 930} />;
}

function BacktestSection({ data }: { data: BacktestResponse }) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const share = asFractionPercent(data.targets.share_inside_p10_p90);
  const target = asFractionPercent(data.targets.target);
  const upperTail = data.projects.filter((project) => project.in_tail);

  const classTable: TableSpec = {
    caption: t('credibility.classTitle'),
    columns: [
      { key: 'label', label: t('credibility.classKey'), align: 'left' },
      { key: 'n', label: t('credibility.projects'), align: 'right' },
      { key: 'costMedian', label: t('credibility.costMedian'), align: 'right' },
      { key: 'costSigma', label: t('credibility.costSigma'), align: 'right' },
      { key: 'durationMedian', label: t('credibility.durationMedian'), align: 'right' },
      { key: 'durationSigma', label: t('credibility.durationSigma'), align: 'right' },
      { key: 'sample', label: t('source.sample'), align: 'left' },
    ],
    rows: data.class_summary.map((summary) => ({
      label: summary.label[locale],
      n: formatInteger(summary.n_projects, locale),
      costMedian: formatNumber(summary.cost_median_eur_kw, locale, { maximumSignificantDigits: 3 }),
      costSigma: formatNumber(summary.cost_sigma_log, locale, { maximumSignificantDigits: 3 }),
      durationMedian: formatNumber(summary.duration_median_years, locale, { maximumSignificantDigits: 3 }),
      durationSigma: formatNumber(summary.duration_sigma_log, locale, { maximumSignificantDigits: 3 }),
      sample: summary.small_sample ? (
        <span className="inline-flex items-center gap-1 text-warn">
          <Icon name="database" size={12} />
          {t('credibility.smallSample')}
        </span>
      ) : (
        <span className="text-muted">{t('badges.sampleOk')}</span>
      ),
    })),
  };

  return (
    <section aria-labelledby="cred-backtest-title" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="cred-backtest-title" className="text-xl font-semibold tracking-tight text-ink">
          {t('credibility.backtestTitle')}
        </h2>
        <p className="text-xs text-muted">
          {t('credibility.generated', { date: formatDate(data.generated_at, locale) })} ·{' '}
          {t('credibility.dataVersion', { version: data.data_version })}
        </p>
      </div>
      <p className="max-w-[1000px] text-sm leading-5 text-muted">{t('credibility.backtestIntro')}</p>

      <div className="hairline-card p-4">
        <h3 className="text-sm font-semibold text-ink">{t('credibility.methodology')}</h3>
        <p className="mt-1 text-sm leading-5 text-muted">{getLocalized(data.methodology, locale)}</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="hairline-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs text-muted">{t('credibility.insideShare')}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">
                {formatPercentAuto(data.targets.share_inside_p10_p90, locale)}
              </p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="text-xs text-muted">
                {t('credibility.target', { value: formatPercentAuto(data.targets.target, locale) })}
              </span>
              {data.targets.tail_expectations_met ? (
                <span className="inline-flex items-center gap-1 text-xs text-pos">
                  <Icon name="check" size={13} />
                  {t('credibility.tailMet')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-warn">
                  <Icon name="alert-triangle" size={13} />
                  {t('credibility.tailNotMet')}
                </span>
              )}
            </div>
          </div>
          <div className="relative mt-4 h-[10px] rounded bg-surface-3">
            <div
              className="absolute inset-y-0 left-0 rounded bg-accent"
              style={{ width: `${clamp(share ?? 0, 0, 100)}%` }}
            />
            <div
              className="absolute -top-1 h-[18px] w-[2px] bg-ink"
              style={{ left: `${clamp(target ?? 0, 0, 100)}%` }}
              title={t('credibility.target', { value: formatPercentAuto(data.targets.target, locale) })}
            />
          </div>
          <p className="mt-2 text-xs leading-5 text-muted">{getLocalized(data.targets.narrative, locale)}</p>
        </div>
        <div className="hairline-card border-warn-border bg-warn-soft p-4 text-warn">
          <p className="flex items-start gap-2 text-sm font-medium leading-5">
            <Icon name="alert-triangle" size={16} className="mt-[2px] shrink-0" />
            {t('credibility.truth')}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-base font-semibold text-ink">{t('credibility.classTitle')}</h3>
        <DataTable table={classTable} maxHeight={320} minWidth={760} />
      </div>

      <div className="space-y-2">
        <h3 className="text-base font-semibold text-ink">{t('credibility.projectsTitle')}</h3>
        {data.projects.length > 0 ? (
          <BacktestProjectTable projects={data.projects} caption={t('credibility.projectsTitle')} />
        ) : (
          <p className="text-sm text-muted">{t('credibility.noBacktest')}</p>
        )}
      </div>

      <div className="space-y-2">
        <h3 className="text-base font-semibold text-ink">{t('credibility.tailTitle')}</h3>
        <p className="text-sm text-muted">{t('credibility.tailIntro')}</p>
        {upperTail.length > 0 ? (
          <BacktestProjectTable
            projects={upperTail}
            caption={t('credibility.tailTitle')}
            compact
          />
        ) : (
          <p className="text-sm text-muted">{t('credibility.noTail')}</p>
        )}
      </div>
    </section>
  );
}

export function CredibilityView() {
  const { t } = useTranslation();
  const result = useCaseStore((state) => state.result);
  const defaults = useCaseStore((state) => state.defaults);
  const locale = useCaseStore((state) => state.locale);
  const sources = useSources(true);
  const backtest = useBacktest(true);
  if (!result) return null;

  const inputs = result.resolved.inputs;
  const counts = {
    M: inputs.filter((input) => input.tag === 'M').length,
    R: inputs.filter((input) => input.tag === 'R').length,
    A: inputs.filter((input) => input.tag === 'A').length,
  };
  const confidence = computeDataConfidence(defaults, result);

  return (
    <div
      role="tabpanel"
      id="panel-credibility"
      aria-labelledby="tab-credibility"
      tabIndex={0}
      className="space-y-6 focus-visible:outline-none"
    >
      <div>
        <p className="max-w-[1000px] text-sm leading-5 text-muted">{t('credibility.intro')}</p>
        <p className="mt-1 text-xs text-muted">{t('credibility.publishNote')}</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="hairline-card p-4" aria-labelledby="cred-tags-title">
          <h2 id="cred-tags-title" className="text-base font-semibold text-ink">
            {t('credibility.tagSummaryTitle')}
          </h2>
          <p className="mt-1 text-xs text-muted">{t('credibility.tagSummaryIntro')}</p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {(['M', 'R', 'A'] as const).map((tag) => (
              <div key={tag} className="rounded border border-line px-2 py-1.5">
                <div className="flex items-center gap-1.5">
                  <TagBadge tag={tag} />
                  <span className="text-xs text-muted">{t(`tags.${tag}.label`)}</span>
                </div>
                <p className="mt-1 text-base font-semibold tabular-nums text-ink">
                  {formatInteger(counts[tag], locale)}
                </p>
                <p className="text-[11px] text-muted">{t('credibility.inputsCount', { count: counts[tag] })}</p>
              </div>
            ))}
          </div>
          <div className="mt-4">
            <VarianceByTag shares={result.variance_by_tag} />
          </div>
          <p className="mt-2 text-xs text-muted">
            {t('confidence.varianceA', {
              share:
                confidence.aShare === null ? '—' : formatPercent(confidence.aShare, locale, { digits: 1 }),
            })}
          </p>
        </section>

        <section className="hairline-card p-4" aria-labelledby="cred-warnings-title">
          <h2 id="cred-warnings-title" className="text-base font-semibold text-ink">
            {t('credibility.warningsTitle')}
          </h2>
          <p className="mt-1 text-xs text-muted">{t('credibility.warningsIntro')}</p>
          {result.warnings.length === 0 ? (
            <p className="mt-3 text-sm text-muted">{t('credibility.noWarnings')}</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {result.warnings.map((warning, index) => (
                <li key={`${warning.code}-${index}`} className="rounded border border-line px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={warning.severity} />
                    <span className="text-sm font-medium text-ink">
                      {warningTitle(warning.code, t)}
                    </span>
                    <code className="ml-auto text-[10px] text-muted">{warning.code}</code>
                  </div>
                  <p className="mt-1 text-sm leading-5 text-ink">
                    {warning.message[locale] || warning.message.it || warning.message.en}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section aria-labelledby="cred-sources-title" className="space-y-2">
        <h2 id="cred-sources-title" className="text-xl font-semibold tracking-tight text-ink">
          {t('credibility.sourcesTitle')}
        </h2>
        <p className="max-w-[1000px] text-sm text-muted">{t('credibility.sourcesIntro')}</p>
        {sources.loading ? (
          <div className="space-y-2" aria-live="polite">
            <div className="skeleton h-4 w-48" />
            <div className="skeleton h-24 w-full" />
            <p className="text-xs text-muted">{t('credibility.loading')}</p>
          </div>
        ) : sources.failure ? (
          <ErrorState
            failure={sources.failure}
            onRetry={sources.reload}
            title={t('credibility.sourcesError')}
            variant="inline"
          />
        ) : sources.data ? (
          <SourceTable data={sources.data} />
        ) : (
          <p className="text-sm text-muted">{t('credibility.noSources')}</p>
        )}
      </section>

      {backtest.loading ? (
        <div className="space-y-2" aria-live="polite">
          <div className="skeleton h-5 w-48" />
          <div className="skeleton h-28 w-full" />
          <p className="text-xs text-muted">{t('credibility.loading')}</p>
        </div>
      ) : backtest.failure ? (
        <ErrorState
          failure={backtest.failure}
          onRetry={backtest.reload}
          title={t('credibility.backtestError')}
          variant="inline"
        />
      ) : backtest.data ? (
        <BacktestSection data={backtest.data} />
      ) : (
        <p className="text-sm text-muted">{t('credibility.noBacktest')}</p>
      )}
    </div>
  );
}
