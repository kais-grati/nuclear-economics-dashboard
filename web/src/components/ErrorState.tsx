import { useTranslation } from 'react-i18next';
import type { Failure } from '../api/client';
import { apiBaseDisplay } from '../api/client';
import { Icon } from './Icon';

type Props = {
  failure: Failure | null;
  onRetry: () => void;
  title?: string;
  body?: string;
  variant?: 'full' | 'inline';
};

export function ErrorState({ failure, onRetry, title, body, variant = 'full' }: Props) {
  const { t } = useTranslation();
  const base = apiBaseDisplay();
  const isHttp = failure?.kind === 'http';
  const defaultBody =
    failure?.kind === 'network'
      ? t('errors.apiBody', { base })
      : isHttp
        ? t('errors.http', { status: failure?.status ?? '—' })
        : failure?.kind === 'invalid'
          ? t('errors.invalid')
          : t('errors.unknown');

  const content = (
    <div
      role="alert"
      className={`rounded-md border border-warn-border bg-warn-soft p-4 text-warn ${
        variant === 'full' ? 'mx-auto max-w-[620px]' : ''
      }`}
    >
      <div className="flex items-start gap-2">
        <Icon name="alert-triangle" size={18} className="mt-[1px] shrink-0" />
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{title ?? t('errors.apiTitle')}</h2>
          <p className="mt-1 text-sm leading-5">{body ?? defaultBody}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="rounded border border-current px-2.5 py-1 text-sm font-medium hover:bg-warn-soft"
              onClick={onRetry}
            >
              <span className="inline-flex items-center gap-1.5">
                <Icon name="reset" size={14} />
                {t('errors.retry')}
              </span>
            </button>
            <span className="text-xs opacity-90">{base}</span>
          </div>
          {failure?.message || failure?.code ? (
            <details className="mt-2 text-xs">
              <summary className="cursor-pointer select-none">{t('errors.details')}</summary>
              <p className="mt-1 break-words">
                {failure.code ? `${failure.code}: ` : ''}
                {failure.message ?? ''}
              </p>
              {failure.fields ? (
                <ul className="mt-1 list-disc pl-4">
                  {Object.entries(failure.fields).map(([field, message]) => (
                    <li key={field}>
                      {field}: {message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </details>
          ) : null}
        </div>
      </div>
    </div>
  );

  if (variant === 'inline') return content;
  return <div className="py-10">{content}</div>;
}
