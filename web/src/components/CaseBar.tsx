import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useCaseStore } from '../stores/useCaseStore';
import { getLocalized } from '../lib/format';
import { ExportMenu } from './ExportMenu';
import { Icon } from './Icon';

function Selector({
  label,
  value,
  disabled,
  onChange,
  children,
}: {
  label: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-0.5">
      <span className="text-xs font-medium text-muted">{label}</span>
      <select
        className="select-control"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
      >
        {children}
      </select>
    </label>
  );
}

export function CaseBar() {
  const { t } = useTranslation();
  const defaults = useCaseStore((state) => state.defaults);
  const defaultsLoading = useCaseStore((state) => state.defaultsLoading);
  const locale = useCaseStore((state) => state.locale);
  const theme = useCaseStore((state) => state.theme);
  const preset = useCaseStore((state) => state.preset);
  const financing = useCaseStore((state) => state.financing);
  const priceScenario = useCaseStore((state) => state.priceScenario);
  const setFinancing = useCaseStore((state) => state.setFinancing);
  const setPriceScenario = useCaseStore((state) => state.setPriceScenario);
  const selectPreset = useCaseStore((state) => state.selectPreset);
  const setLocale = useCaseStore((state) => state.setLocale);
  const setTheme = useCaseStore((state) => state.setTheme);
  const setActiveTab = useCaseStore((state) => state.setActiveTab);
  const result = useCaseStore((state) => state.result);

  const compare = () => {
    setActiveTab('compare');
    window.setTimeout(() => {
      document.getElementById('workspace-tabs')?.scrollIntoView({ block: 'start' });
      document.getElementById('tab-compare')?.focus({ preventScroll: true });
    }, 30);
  };

  return (
    <div className="border-b border-line bg-surface">
      <div className="shell flex flex-wrap items-center gap-x-4 gap-y-2 py-2">
        <div className="flex min-w-0 shrink-0 items-center gap-2.5">
          <div className="h-7 w-1 rounded-sm bg-accent" aria-hidden="true" />
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold leading-5 tracking-tight text-ink">
              Nucleare <span className="px-0.5 font-normal text-accent">/</span> Italia
            </h1>
            <p className="truncate text-[11px] leading-4 text-muted">{t('app.kicker')}</p>
          </div>
        </div>

        <div className="hidden min-w-0 flex-1 flex-wrap items-end gap-2 md:flex">
          <div className="min-w-[130px] flex-1 md:max-w-[190px]">
            <Selector
              label={t('casebar.preset')}
              value={preset}
              disabled={!defaults || defaultsLoading}
              onChange={(value) => void selectPreset(value)}
            >
              {defaults?.presets.map((item) => (
                <option key={item.id} value={item.id}>
                  {getLocalized(item.short_name, locale)}
                </option>
              ))}
            </Selector>
          </div>
          <div className="min-w-[140px] flex-1 md:max-w-[210px]">
            <Selector
              label={t('casebar.financing')}
              value={financing}
              disabled={!defaults || defaultsLoading}
              onChange={setFinancing}
            >
              {defaults?.financings.map((item) => (
                <option key={item.id} value={item.id}>
                  {getLocalized(item.name, locale)}
                </option>
              ))}
            </Selector>
          </div>
          <div className="min-w-[140px] flex-1 md:max-w-[210px]">
            <Selector
              label={t('casebar.priceScenario')}
              value={priceScenario}
              disabled={!defaults || defaultsLoading}
              onChange={setPriceScenario}
            >
              {defaults?.price_scenarios.map((item) => (
                <option key={item.id} value={item.id}>
                  {getLocalized(item.name, locale)}
                </option>
              ))}
            </Selector>
          </div>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <div
            className="flex items-center rounded border border-line-strong bg-surface p-0.5"
            role="group"
            aria-label={t('casebar.language')}
          >
            {(['it', 'en'] as const).map((code) => (
              <button
                key={code}
                type="button"
                lang={code}
                className={`rounded px-1.5 py-0.5 text-xs font-medium ${
                  locale === code ? 'bg-accent-soft text-accent' : 'text-muted hover:text-ink'
                }`}
                aria-pressed={locale === code}
                title={code === 'it' ? t('casebar.italian') : t('casebar.english')}
                onClick={() => setLocale(code)}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded border border-line-strong bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink"
            aria-label={theme === 'dark' ? t('casebar.themeToLight') : t('casebar.themeToDark')}
            title={theme === 'dark' ? t('casebar.themeToLight') : t('casebar.themeToDark')}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={15} />
          </button>
          <button
            type="button"
            className="hidden items-center gap-1.5 rounded border border-line-strong bg-surface px-2 py-1.5 text-sm text-ink hover:bg-surface-2 disabled:opacity-50 sm:inline-flex"
            onClick={compare}
            disabled={!result}
          >
            <Icon name="compare" size={15} />
            {t('casebar.compare')}
          </button>
          <ExportMenu />
        </div>
      </div>
    </div>
  );
}
