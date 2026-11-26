import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { InputSpec, Locale } from '../api/types';
import {
  clamp,
  formatInputDisplay,
  formatNumber,
  formatUnit,
  getLocalized,
  inputDecimals,
  inputDisplayValue,
  inputRawValue,
  inputStep,
  isFiniteNumber,
  isFractionUnit,
  parseLocalizedNumber,
} from '../lib/format';
import { Icon } from './Icon';
import { PlaceholderBadge, TagBadge } from './Badge';
import { SourcePopover } from './SourcePopover';

type Props = {
  input: InputSpec;
  defaultValue: number;
  value: number;
  locale: Locale;
  priceYear: number | null;
  currency: string;
  changed: boolean;
  onCommit: (rawValue: number) => void;
  onReset: () => void;
};

export function InputRow({
  input,
  defaultValue,
  value,
  locale,
  priceYear,
  currency,
  changed,
  onCommit,
  onReset,
}: Props) {
  const { t } = useTranslation();
  const inputId = useId();
  const labelId = `${inputId}-label`;
  const hintId = `${inputId}-hint`;
  const [text, setText] = useState(() => formatInputDisplay(input, value, locale));
  const [invalid, setInvalid] = useState(false);
  const focusedRef = useRef(false);
  const label = getLocalized(input.label, locale);

  useEffect(() => {
    if (!focusedRef.current) {
      setText(formatInputDisplay(input, value, locale));
      setInvalid(false);
    }
  }, [input, value, locale]);

  const minDisplay = inputDisplayValue(input, input.min);
  const maxDisplay = inputDisplayValue(input, input.max);
  const stepDisplay = inputStep(input);
  const valueDisplay = inputDisplayValue(input, value);
  const clampedDisplay = clamp(valueDisplay, minDisplay, maxDisplay);
  const unit =
    input.display === 'percent'
      ? '%'
      : isFractionUnit(input.unit)
        ? t('units.fraction')
        : formatUnit(input.unit, priceYear, currency);
  const decimals = inputDecimals(input);
  const isPlaceholder = input.status === 'placeholder';

  const commitDisplay = (displayValue: number) => {
    const raw = inputRawValue(input, displayValue);
    onCommit(raw);
  };

  const commitText = () => {
    const parsed = parseLocalizedNumber(text);
    if (parsed === null) {
      setText(formatInputDisplay(input, value, locale));
      setInvalid(false);
      return;
    }
    if (parsed < minDisplay || parsed > maxDisplay) {
      const clamped = clamp(parsed, minDisplay, maxDisplay);
      setInvalid(false);
      setText(formatInputDisplay(input, inputRawValue(input, clamped), locale));
      commitDisplay(clamped);
      return;
    }
    setInvalid(false);
    setText(formatInputDisplay(input, inputRawValue(input, parsed), locale));
    commitDisplay(parsed);
  };

  const distribution = input.distribution;
  const showDistribution =
    distribution &&
    (isFiniteNumber(distribution.p10) || isFiniteNumber(distribution.p90));

  return (
    <div className="border-b border-line px-3 py-2.5 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <label
          id={labelId}
          htmlFor={inputId}
          className="min-w-0 flex-1 text-[13px] font-medium leading-5 text-ink"
        >
          {label}
        </label>
        <TagBadge tag={input.tag} />
        {isPlaceholder ? <PlaceholderBadge /> : null}
        {changed ? (
          <>
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
              title={t('badges.modified')}
            />
            <span className="sr-only">{t('badges.modified')}</span>
            <button
              type="button"
              className="inline-flex h-5 w-5 items-center justify-center rounded text-muted hover:bg-surface-2 hover:text-ink"
              aria-label={t('rail.resetInput', { label })}
              title={t('rail.resetInput', { label })}
              onClick={onReset}
            >
              <Icon name="reset" size={13} />
            </button>
          </>
        ) : null}
        <SourcePopover input={input} locale={locale} />
      </div>

      <div className="mt-1.5 flex items-center gap-2">
        <input
          type="range"
          min={minDisplay}
          max={maxDisplay}
          step={stepDisplay}
          value={clampedDisplay}
          aria-labelledby={labelId}
          aria-valuetext={`${formatInputDisplay(input, value, locale)} ${unit}`}
          aria-describedby={hintId}
          title={t('a11y.range', {
            min: formatNumber(minDisplay, locale, { maximumFractionDigits: decimals }),
            max: formatNumber(maxDisplay, locale, { maximumFractionDigits: decimals }),
          })}
          onChange={(event) => {
            const displayValue = Number(event.target.value);
            if (Number.isFinite(displayValue)) {
              commitDisplay(displayValue);
            }
          }}
        />
        <div className="w-[112px] shrink-0">
          <div
            className={`flex items-center rounded border bg-surface ${
              invalid ? 'border-neg' : 'border-line-strong'
            }`}
          >
            <input
              id={inputId}
              type="text"
              inputMode="decimal"
              role="spinbutton"
              aria-valuenow={Number.isFinite(valueDisplay) ? valueDisplay : undefined}
              aria-valuemin={minDisplay}
              aria-valuemax={maxDisplay}
              aria-valuetext={`${text || '—'} ${unit}`}
              aria-invalid={invalid}
              aria-describedby={hintId}
              className="num-input w-full border-0 bg-transparent px-1.5 py-1 text-[13px] focus-visible:outline-none"
              value={text}
              onFocus={() => {
                focusedRef.current = true;
                setText(formatInputDisplay(input, value, locale));
              }}
              onChange={(event) => {
                const next = event.target.value;
                setText(next);
                const parsed = parseLocalizedNumber(next);
                if (parsed !== null) {
                  setInvalid(parsed < minDisplay || parsed > maxDisplay);
                  if (parsed >= minDisplay && parsed <= maxDisplay) {
                    commitDisplay(parsed);
                  }
                } else {
                  setInvalid(next.trim().length > 0);
                }
              }}
              onBlur={() => {
                focusedRef.current = false;
                commitText();
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.currentTarget.blur();
                } else if (event.key === 'Escape') {
                  setText(formatInputDisplay(input, value, locale));
                  setInvalid(false);
                  event.currentTarget.blur();
                } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                  event.preventDefault();
                  const direction = event.key === 'ArrowUp' ? 1 : -1;
                  const next = clamp(clampedDisplay + direction * stepDisplay, minDisplay, maxDisplay);
                  setText(formatInputDisplay(input, inputRawValue(input, next), locale));
                  commitDisplay(next);
                }
              }}
            />
          </div>
          <p className="mt-0.5 truncate text-right text-[10px] leading-3 text-muted" title={unit}>
            {unit}
          </p>
        </div>
      </div>

      <div id={hintId} className="mt-1 flex flex-wrap items-center justify-between gap-x-2 text-[11px] leading-4 text-muted">
        <span>
          {t('rail.min')} {formatNumber(minDisplay, locale, { maximumFractionDigits: decimals })} ·{' '}
          {t('rail.max')} {formatNumber(maxDisplay, locale, { maximumFractionDigits: decimals })}
        </span>
        {showDistribution ? (
          <span>
            P10–P90{' '}
            {formatNumber(
              isFiniteNumber(distribution?.p10) ? inputDisplayValue(input, distribution.p10) : null,
              locale,
              { maximumSignificantDigits: 3 },
            )}
            {' – '}
            {formatNumber(
              isFiniteNumber(distribution?.p90) ? inputDisplayValue(input, distribution.p90) : null,
              locale,
              { maximumSignificantDigits: 3 },
            )}
          </span>
        ) : (
          <span>
            {t('rail.defaultValue')}:{' '}
            {formatNumber(
              inputDisplayValue(input, defaultValue),
              locale,
              { maximumSignificantDigits: 3 },
            )}
          </span>
        )}
      </div>
      {invalid ? (
        <p className="mt-1 text-[11px] leading-4 text-neg" role="alert">
          {t('errors.inputRange', {
            label,
            min: formatNumber(minDisplay, locale, { maximumFractionDigits: decimals }),
            max: formatNumber(maxDisplay, locale, { maximumFractionDigits: decimals }),
          })}
        </p>
      ) : null}
    </div>
  );
}
