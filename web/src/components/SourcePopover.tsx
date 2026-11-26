import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { InputSpec, Locale } from '../api/types';
import {
  formatDate,
  formatNumber,
  getLocalized,
  inputDisplayValue,
  isFiniteNumber,
} from '../lib/format';
import { Icon } from './Icon';
import { TagBadge } from './Badge';

type Props = {
  input: InputSpec;
  locale: Locale;
};

export function SourcePopover({ input, locale }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const pinnedRef = useRef(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();
  const label = getLocalized(input.label, locale);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        pinnedRef.current = false;
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        pinnedRef.current = false;
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const sample = input.sample_size;
  const distribution = input.distribution;
  const distLabel = distribution
    ? t(`source.distributionKinds.${distribution.kind}`)
    : null;
  const displayDist = (value: number | null | undefined) =>
    isFiniteNumber(value) ? inputDisplayValue(input, value) : null;

  return (
    <div
      ref={wrapRef}
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => {
        if (!pinnedRef.current) setOpen(false);
      }}
      onBlur={(event) => {
        if (!pinnedRef.current && !event.currentTarget.contains(event.relatedTarget as Node)) {
          setOpen(false);
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="inline-flex h-5 w-5 items-center justify-center rounded text-muted hover:bg-surface-2 hover:text-ink"
        aria-label={t('rail.sourceFor', { label })}
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onFocus={() => setOpen(true)}
        onClick={() => {
          if (open && pinnedRef.current) {
            pinnedRef.current = false;
            setOpen(false);
          } else {
            pinnedRef.current = true;
            setOpen(true);
          }
        }}
      >
        <Icon name="info-square" size={13} />
      </button>
      {open ? (
        <div
          id={popoverId}
          role="dialog"
          aria-label={`${t('source.title')} — ${label}`}
          className="absolute left-0 top-full z-50 mt-1 w-[300px] max-w-[calc(100vw-32px)] rounded-md border border-line-strong bg-surface p-3 text-xs shadow-md"
        >
          <div className="mb-2 flex items-start justify-between gap-2">
            <p className="font-semibold text-ink">{t('source.title')}</p>
            <button
              type="button"
              className="rounded p-0.5 text-muted hover:bg-surface-2 hover:text-ink"
              aria-label={t('source.close')}
              onClick={() => {
                pinnedRef.current = false;
                setOpen(false);
                triggerRef.current?.focus();
              }}
            >
              <Icon name="close" size={13} />
            </button>
          </div>
          <dl className="space-y-1.5">
            <div className="flex items-start gap-2">
              <dt className="w-20 shrink-0 text-muted">{t('source.source')}</dt>
              <dd className="min-w-0 flex-1 text-ink">{input.source || t('source.none')}</dd>
            </div>
            <div className="flex items-start gap-2">
              <dt className="w-20 shrink-0 text-muted">{t('source.date')}</dt>
              <dd className="min-w-0 flex-1 text-ink">{formatDate(input.source_date, locale)}</dd>
            </div>
            <div className="flex items-start gap-2">
              <dt className="w-20 shrink-0 text-muted">{t('source.url')}</dt>
              <dd className="min-w-0 flex-1 break-all">
                {input.url ? (
                  <a
                    href={input.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="muted-link"
                    aria-label={`${t('source.open')} (${t('a11y.opensNewTab')})`}
                  >
                    {input.url}
                  </a>
                ) : (
                  <span className="text-muted">{t('source.noUrl')}</span>
                )}
              </dd>
            </div>
            <div className="flex items-start gap-2">
              <dt className="w-20 shrink-0 text-muted">{t('source.sample')}</dt>
              <dd className="min-w-0 flex-1 text-ink">
                {sample === null || sample === undefined
                  ? t('units.notAvailable')
                  : t('source.sampleUnit', { n: formatNumber(sample, locale, { maximumSignificantDigits: 3 }) })}
              </dd>
            </div>
            <div className="flex items-start gap-2">
              <dt className="w-20 shrink-0 text-muted">{t('source.tag')}</dt>
              <dd className="flex min-w-0 flex-1 items-center gap-1.5">
                <TagBadge tag={input.tag} />
                <span className="text-ink">{t(`tags.${input.tag}.long`)}</span>
              </dd>
            </div>
            {distribution && distLabel ? (
              <div className="flex items-start gap-2">
                <dt className="w-20 shrink-0 text-muted">{t('source.distribution')}</dt>
                <dd className="min-w-0 flex-1 text-ink">
                  {distLabel}
                  <span className="block text-muted">
                    {t('source.distributionSummary', {
                      kind: distLabel,
                      p10: formatNumber(displayDist(distribution.p10), locale, { maximumSignificantDigits: 3 }),
                      p50: formatNumber(displayDist(distribution.p50), locale, { maximumSignificantDigits: 3 }),
                      p90: formatNumber(displayDist(distribution.p90), locale, { maximumSignificantDigits: 3 }),
                    })}
                  </span>
                  {isFiniteNumber(distribution.sigma_log) ? (
                    <span className="block text-muted">σ log = {formatNumber(distribution.sigma_log, locale, { maximumSignificantDigits: 3 })}</span>
                  ) : null}
                </dd>
              </div>
            ) : null}
            {input.notes ? (
              <div className="flex items-start gap-2">
                <dt className="w-20 shrink-0 text-muted">{t('source.notes')}</dt>
                <dd className="min-w-0 flex-1 text-ink">{input.notes}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      ) : null}
    </div>
  );
}
