import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BreakevenItem } from '../api/types';
import { useCaseStore } from '../stores/useCaseStore';
import { currentValueForBreakeven, findInputDistribution } from '../lib/case';
import {
  clamp,
  formatMetricValue,
  formatNumber,
  formatPercent,
  formatPercentAuto,
  formatPercentile,
  formatUnit,
  getLocalized,
  isFiniteNumber,
  parseLocalizedNumber,
  relationPhrase,
} from '../lib/format';
import { StatusBadge, TagBadge } from '../components/Badge';
import { Icon } from '../components/Icon';

function TargetPricePanel() {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const defaults = useCaseStore((state) => state.defaults);
  const result = useCaseStore((state) => state.result);
  const targetPrice = useCaseStore((state) => state.targetPrice);
  const setTargetPrice = useCaseStore((state) => state.setTargetPrice);
  const resetTargetPrice = useCaseStore((state) => state.resetTargetPrice);
  const id = useId();
  const defaultTarget = defaults?.simulation.default_target_price_eur_mwh ?? null;
  const effectiveTarget = targetPrice ?? result?.resolved.target_price_eur_mwh ?? defaultTarget;
  const [text, setText] = useState(() =>
    isFiniteNumber(effectiveTarget) ? String(Number(effectiveTarget.toPrecision(6))) : '',
  );
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current && isFiniteNumber(effectiveTarget)) {
      setText(String(Number(effectiveTarget.toPrecision(6))));
    }
  }, [effectiveTarget]);

  const priceYear = result?.meta.price_year ?? defaults?.price_year ?? null;
  const currency = defaults?.currency ?? 'EUR';
  const unit = formatUnit('EUR/MWh', priceYear, currency);
  const currentLcoe = result ? result.kpis.lcoe : null;
  const lcoeMedian = currentLcoe
    ? isFiniteNumber(currentLcoe.median)
      ? currentLcoe.median
      : currentLcoe.p50
    : null;
  const runTarget = result?.resolved.target_price_eur_mwh ?? null;
  const relation =
    isFiniteNumber(lcoeMedian) && isFiniteNumber(runTarget)
      ? relationPhrase(lcoeMedian, runTarget)
      : null;
  const pNegative = result?.kpis.p_npv_negative;
  const sliderMin = 1;
  const sliderMax = Math.max(300, Math.ceil((effectiveTarget ?? 0) * 1.15));
  const targetForSlider = isFiniteNumber(effectiveTarget) ? clamp(effectiveTarget, sliderMin, sliderMax) : 1;

  const commit = (value: number) => {
    if (Number.isFinite(value) && value > 0) {
      setTargetPrice(value);
    }
  };

  return (
    <section className="hairline-card p-4" aria-labelledby={`${id}-title`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id={`${id}-title`} className="text-base font-semibold text-ink">
            {t('breakeven.targetTitle')}
          </h3>
          <p className="mt-0.5 text-xs text-muted">{t('breakeven.targetHelp')}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-[190px] shrink-0">
            <div className="flex items-center rounded border border-line-strong bg-surface">
              <input
                type="text"
                inputMode="decimal"
                role="spinbutton"
                aria-label={t('breakeven.targetLabel')}
                aria-valuemin={1}
                aria-valuemax={1000}
                aria-valuenow={isFiniteNumber(effectiveTarget) ? effectiveTarget : undefined}
                className="num-input rounded-r-none border-0 px-2 py-1 focus-visible:outline-none"
                value={text}
                onFocus={() => {
                  focusedRef.current = true;
                }}
                onChange={(event) => {
                  setText(event.target.value);
                  const parsed = parseLocalizedNumber(event.target.value);
                  if (parsed !== null && parsed > 0) commit(parsed);
                }}
                onBlur={() => {
                  focusedRef.current = false;
                  const parsed = parseLocalizedNumber(text);
                  if (parsed === null || parsed <= 0) {
                    setText(isFiniteNumber(effectiveTarget) ? String(effectiveTarget) : '');
                  } else {
                    commit(parsed);
                    setText(String(parsed));
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                  if (event.key === 'Escape') {
                    setText(isFiniteNumber(effectiveTarget) ? String(effectiveTarget) : '');
                    event.currentTarget.blur();
                  }
                }}
              />
              <span className="whitespace-nowrap px-2 text-[11px] text-muted">{unit}</span>
            </div>
          </div>
          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded border border-line-strong text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-40"
            onClick={resetTargetPrice}
            disabled={!isFiniteNumber(defaultTarget) || effectiveTarget === defaultTarget}
            aria-label={t('breakeven.targetReset')}
            title={t('breakeven.targetReset')}
          >
            <Icon name="reset" size={14} />
          </button>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <input
          type="range"
          min={sliderMin}
          max={sliderMax}
          step={1}
          value={targetForSlider}
          aria-label={t('breakeven.targetLabel')}
          aria-valuetext={`${formatNumber(effectiveTarget, locale, { maximumSignificantDigits: 3 })} ${unit}`}
          onChange={(event) => {
            const value = Number(event.target.value);
            if (Number.isFinite(value) && value > 0) {
              commit(value);
              setText(String(value));
            }
          }}
          className="flex-1"
        />
        {isFiniteNumber(defaultTarget) ? (
          <span className="shrink-0 text-xs text-muted">
            {t('breakeven.targetDefault', {
              value: `${formatNumber(defaultTarget, locale, { maximumSignificantDigits: 3 })} ${unit}`,
            })}
          </span>
        ) : null}
      </div>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-muted">LCOE · {t('kpi.median')}</dt>
          <dd className="tabular-nums text-ink">
            {lcoeMedian === null || !currentLcoe
              ? '—'
              : `${formatNumber(lcoeMedian, locale, { maximumSignificantDigits: 3 })} ${formatUnit(currentLcoe.unit, priceYear, currency)}`}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{t('kpi.pNpvNegative')}</dt>
          <dd className="tabular-nums text-ink">
            {isFiniteNumber(pNegative) ? formatPercent(pNegative, locale, { digits: 1 }) : '—'}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{t('casebar.preset')}</dt>
          <dd className="truncate text-ink">{result ? getLocalized(result.resolved.preset_name, locale) : '—'}</dd>
        </div>
      </dl>
      {relation ? (
        <p className="mt-2 text-xs text-muted">
          {t('breakeven.sinceTarget', { relation: t(`breakeven.${relation}`) })}
        </p>
      ) : null}
    </section>
  );
}

function formatDriverValue(
  value: number | null | undefined,
  unit: string | null | undefined,
  percentLike: boolean,
  locale: 'it' | 'en',
  priceYear: number | null,
  currency: string,
): string {
  if (!isFiniteNumber(value)) return '—';
  if (percentLike) return formatPercentAuto(value, locale);
  const formatted = formatMetricValue(value, unit, locale, priceYear, currency);
  return `${formatted.value} ${formatted.unit}`.trim();
}

function BreakEvenCard({ item }: { item: BreakevenItem }) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  const defaults = useCaseStore((state) => state.defaults);
  const result = useCaseStore((state) => state.result);
  if (!result) return null;
  const priceYear = result.meta.price_year ?? defaults?.price_year ?? null;
  const currency = defaults?.currency ?? 'EUR';
  const inputs = result.resolved.inputs;
  const current = currentValueForBreakeven(item, result, inputs);
  const reference = findInputDistribution(item, inputs);
  const label = item.label ? getLocalized(item.label, locale) : t(`breakeven.drivers.${item.driver}`, { defaultValue: item.driver });
  const percentLike =
    item.unit.includes('%') ||
    current?.input?.display === 'percent' ||
    item.driver === 'wacc' ||
    item.driver === 'discount_rate' ||
    item.driver === 'capacity_factor';
  const percentile = formatPercentile(item.percentile, locale);
  const limitDisplay = formatDriverValue(item.value, item.unit, percentLike, locale, priceYear, currency);
  const currentDisplay = current
    ? formatDriverValue(current.value, item.unit, percentLike, locale, priceYear, currency)
    : '—';
  const dist = reference?.distribution;
  const scaleValues: number[] = [];
  const toScale = (value: number) => (percentLike && Math.abs(value) <= 1.5 ? value * 100 : value);
  if (dist && isFiniteNumber(dist.p10)) scaleValues.push(toScale(dist.p10));
  if (dist && isFiniteNumber(dist.p90)) scaleValues.push(toScale(dist.p90));
  if (isFiniteNumber(item.value)) scaleValues.push(toScale(item.value));
  if (current && isFiniteNumber(current.value)) scaleValues.push(toScale(current.value));
  const hasScale = scaleValues.length >= 2 && isFiniteNumber(item.value) && Boolean(current);
  const min = hasScale ? Math.min(...scaleValues) : 0;
  const max = hasScale ? Math.max(...scaleValues) : 1;
  const pad = hasScale ? (max - min) * 0.08 || Math.abs(max) * 0.08 || 1 : 1;
  const low = min - pad;
  const high = max + pad;
  const pos = (value: number) => clamp(((toScale(value) - low) / (high - low)) * 100, 0, 100);
  const p10Position = dist && isFiniteNumber(dist.p10) ? pos(dist.p10) : null;
  const p90Position = dist && isFiniteNumber(dist.p90) ? pos(dist.p90) : null;
  const statusTone =
    item.status === 'solved' ? 'positive' : item.status === 'not_solvable' ? 'warning' : 'neutral';
  const statusIcon =
    item.status === 'solved' ? 'check' : item.status === 'not_solvable' ? 'circle-slash' : 'minus';
  const statusLabel =
    item.status === 'solved'
      ? t('badges.solved')
      : item.status === 'not_solvable'
        ? t('badges.notSolvable')
        : t('badges.notApplicable');
  const limitOutside =
    p10Position !== null && p90Position !== null && isFiniteNumber(item.value)
      ? pos(item.value) < Math.min(p10Position, p90Position) ||
        pos(item.value) > Math.max(p10Position, p90Position)
      : false;

  return (
    <article className="hairline-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">{label}</h3>
        <StatusBadge tone={statusTone} icon={statusIcon}>
          {statusLabel}
        </StatusBadge>
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="text-xs text-muted">{t('breakeven.limit')}</span>
        <span className="text-xl font-semibold tabular-nums text-ink">{limitDisplay}</span>
      </div>
      <dl className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
        <div>
          <dt className="text-muted">{t('breakeven.current')}</dt>
          <dd className="tabular-nums text-ink">{currentDisplay}</dd>
        </div>
        <div>
          <dt className="text-muted">{t('breakeven.percentile')}</dt>
          <dd className="tabular-nums text-ink">{percentile ?? t('breakeven.percentileNone')}</dd>
        </div>
      </dl>

      {hasScale && p10Position !== null && p90Position !== null ? (
        <div
          className="mt-3"
          role="img"
          aria-label={`${label}: ${t('breakeven.scale')}. ${t('breakeven.current')} ${currentDisplay}. ${t('breakeven.limit')} ${limitDisplay}.`}
        >
          <div className="relative h-[10px] rounded bg-surface-3">
            <div
              className="absolute top-0 h-[10px] rounded bg-surface-2 ring-1 ring-inset ring-line"
              style={{
                left: `${Math.min(p10Position, p90Position)}%`,
                width: `${Math.abs(p90Position - p10Position)}%`,
              }}
            />
            {current ? (
              <span
                className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 border-2 border-surface bg-accent"
                style={{ left: `${pos(current.value)}%` }}
              />
            ) : null}
            {isFiniteNumber(item.value) ? (
              <span
                className="absolute top-1/2 h-3.5 w-[2px] -translate-x-1/2 -translate-y-1/2 bg-warn-strong"
                style={{ left: `${pos(item.value)}%` }}
              />
            ) : null}
          </div>
          <div className="mt-1 flex justify-between gap-2 text-[10px] text-muted">
            <span>
              {t('breakeven.scaleP10')}{' '}
              {dist && isFiniteNumber(dist.p10)
                ? formatDriverValue(dist.p10, item.unit, percentLike, locale, priceYear, currency)
                : '—'}
            </span>
            <span>
              {t('breakeven.scaleP90')}{' '}
              {dist && isFiniteNumber(dist.p90)
                ? formatDriverValue(dist.p90, item.unit, percentLike, locale, priceYear, currency)
                : '—'}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-muted">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-2 rotate-45 border border-surface bg-accent" aria-hidden="true" />
              {t('badges.current')}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-[2px] bg-warn-strong" aria-hidden="true" />
              {t('breakeven.limit')}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-3 rounded-sm bg-surface-2 ring-1 ring-inset ring-line" aria-hidden="true" />
              P10–P90
            </span>
          </div>
          {limitOutside ? <p className="mt-1 text-[11px] text-muted">{t('breakeven.outsideRange')}</p> : null}
        </div>
      ) : (
        <p className="mt-3 text-[11px] text-muted">{t('breakeven.percentileNone')}</p>
      )}

      {item.note ? (
        <p className="mt-3 text-xs leading-4 text-muted">
          <span className="font-medium text-ink-2">{t('breakeven.note')}: </span>
          {getLocalized(item.note, locale)}
        </p>
      ) : null}
      <div className="mt-2 flex items-center gap-2 text-[11px] text-muted">
        {reference ? (
          <>
            <TagBadge tag={reference.tag} />
            <span>{reference.source}</span>
          </>
        ) : null}
      </div>
    </article>
  );
}

export function BreakevenView() {
  const { t } = useTranslation();
  const result = useCaseStore((state) => state.result);
  if (!result) return null;
  return (
    <div
      role="tabpanel"
      id="panel-breakeven"
      aria-labelledby="tab-breakeven"
      tabIndex={0}
      className="space-y-4 focus-visible:outline-none"
    >
      <p className="max-w-[900px] text-sm leading-5 text-muted">{t('breakeven.intro')}</p>
      <TargetPricePanel />
      {result.breakevens.length === 0 ? (
        <p className="text-sm text-muted">{t('breakeven.noBreakEvens')}</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {result.breakevens.map((item) => (
            <BreakEvenCard key={item.driver} item={item} />
          ))}
        </div>
      )}
      <p className="text-xs text-muted">{t('breakeven.methodNote')}</p>
    </div>
  );
}
