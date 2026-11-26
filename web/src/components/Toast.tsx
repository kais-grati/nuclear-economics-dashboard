import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useCaseStore } from '../stores/useCaseStore';
import { Icon } from './Icon';

export function Toast() {
  const { t } = useTranslation();
  const notice = useCaseStore((state) => state.notice);
  const clearNotice = useCaseStore((state) => state.clearNotice);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(clearNotice, 5200);
    return () => window.clearTimeout(timer);
  }, [notice, clearNotice]);

  if (!notice) return null;
  const isError = notice.tone === 'error';
  const toneClass = isError
    ? 'border-neg bg-neg-soft text-neg'
    : notice.tone === 'success'
      ? 'border-pos bg-pos-soft text-pos'
      : 'border-line-strong bg-surface text-ink';

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[70] max-w-[min(420px,calc(100vw-32px))]">
      <div
        role={isError ? 'alert' : 'status'}
        aria-live={isError ? 'assertive' : 'polite'}
        className={`pointer-events-auto flex items-start gap-2 rounded-md border bg-surface px-3 py-2 text-sm shadow-md ${toneClass}`}
      >
        <Icon name={isError ? 'alert-circle' : 'check'} size={15} className="mt-[2px] shrink-0" />
        <p className="min-w-0 flex-1">{t(notice.code, notice.params ?? {})}</p>
        <button
          type="button"
          className="rounded p-0.5 opacity-80 hover:opacity-100"
          onClick={clearNotice}
          aria-label={t('a11y.closeToast')}
        >
          <Icon name="close" size={14} />
        </button>
      </div>
    </div>
  );
}
