import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';

export function BusyStrip({ slow }: { slow: boolean }) {
  const { t } = useTranslation();
  if (!slow) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-line bg-accent-soft text-accent"
    >
      <div className="shell flex items-center gap-2 py-1">
        <Icon name="clock" size={13} />
        <p className="text-xs">{t('errors.busySlow')}</p>
        <span
          className="ml-auto h-[2px] w-24 overflow-hidden rounded bg-surface-3"
          aria-hidden="true"
        >
          <span className="block h-full w-1/2 animate-pulse rounded bg-accent" />
        </span>
      </div>
    </div>
  );
}
