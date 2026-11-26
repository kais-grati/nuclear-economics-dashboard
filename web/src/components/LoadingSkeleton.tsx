import { useTranslation } from 'react-i18next';

export function LoadingSkeleton() {
  const { t } = useTranslation();
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-4">
      <p className="sr-only">{t('errors.busy')}</p>
      <div className="kpi-grid">
        {[0, 1, 2, 3, 4].map((index) => (
          <div key={index} className="hairline-card px-3 py-3">
            <div className="skeleton h-3 w-20" />
            <div className="skeleton mt-3 h-6 w-28" />
            <div className="skeleton mt-2 h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1].map((index) => (
          <div key={index} className="hairline-card p-4">
            <div className="skeleton h-4 w-40" />
            <div className="skeleton mt-2 h-3 w-56" />
            <div className="skeleton mt-4 h-[280px] w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
