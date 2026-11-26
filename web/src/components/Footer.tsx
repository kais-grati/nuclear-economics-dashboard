import { useTranslation } from 'react-i18next';
import { useCaseStore } from '../stores/useCaseStore';
import { formatDate, formatInteger } from '../lib/format';

export function Footer() {
  const { t } = useTranslation();
  const defaults = useCaseStore((state) => state.defaults);
  const result = useCaseStore((state) => state.result);
  const locale = useCaseStore((state) => state.locale);
  const engine = result?.meta.engine_version ?? defaults?.engine_version ?? '—';
  const data = result?.meta.data_version ?? defaults?.data_version ?? '—';
  const seed = result?.meta.seed ?? defaults?.simulation.seed;
  const samples = result?.meta.n_samples ?? defaults?.simulation.default_samples;
  const year = result?.meta.price_year ?? defaults?.price_year;
  const currency = defaults?.currency ?? 'EUR';
  const computed = result?.meta.computed_at;

  return (
    <footer className="mt-10 border-t border-line bg-surface">
      <div className="shell flex flex-col gap-2 py-4 text-xs leading-5 text-muted md:flex-row md:items-start md:justify-between">
        <div>
          <p className="font-medium text-ink-2">{t('footer.product')}</p>
          <p>
            {t('footer.versions', {
              engine,
              data,
              seed: seed === undefined ? '—' : formatInteger(seed, locale),
              samples: samples === undefined ? '—' : formatInteger(samples, locale),
            })}
          </p>
          <p>
            {t('footer.priceYear', { year: year ?? '—', currency })}
            {computed ? ` · ${t('footer.computed', { date: formatDate(computed, locale, { withTime: true }) })}` : ''}
          </p>
        </div>
        <div className="max-w-[640px] md:text-right">
          <p>{t('footer.disclaimer')}</p>
          <p className="mt-1 font-medium text-ink-2">{t('footer.notForecast')}</p>
        </div>
      </div>
    </footer>
  );
}
