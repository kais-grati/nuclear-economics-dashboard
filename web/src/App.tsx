import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from './i18n';
import { useCaseStore } from './stores/useCaseStore';
import { useMediaQuery } from './hooks/useMediaQuery';
import { syncUrl } from './lib/urlState';
import { Banner } from './components/Banner';
import { CaseBar } from './components/CaseBar';
import { BusyStrip } from './components/BusyStrip';
import { ErrorState } from './components/ErrorState';
import { Footer } from './components/Footer';
import { InputRail } from './components/InputRail';
import { KpiStrip } from './components/KpiStrip';
import { LoadingSkeleton } from './components/LoadingSkeleton';
import { MobileSummary } from './components/MobileSummary';
import { PrintSummary } from './components/PrintSummary';
import { Tabs } from './components/Tabs';
import { Toast } from './components/Toast';
import { Icon } from './components/Icon';
import { OverviewView } from './views/OverviewView';
import { BreakevenView } from './views/BreakevenView';
import { RiskView } from './views/RiskView';
import { CompareView } from './views/CompareView';
import { CredibilityView } from './views/CredibilityView';
import { MethodsView } from './views/MethodsView';

function ActiveView() {
  const activeTab = useCaseStore((state) => state.activeTab);
  switch (activeTab) {
    case 'overview':
      return <OverviewView />;
    case 'breakeven':
      return <BreakevenView />;
    case 'risk':
      return <RiskView />;
    case 'compare':
      return <CompareView />;
    case 'credibility':
      return <CredibilityView />;
    case 'methods':
      return <MethodsView />;
    default:
      return <OverviewView />;
  }
}

function RunErrorStrip() {
  const { t } = useTranslation();
  const runError = useCaseStore((state) => state.runError);
  const retry = useCaseStore((state) => state.retry);
  if (!runError) return null;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-start gap-x-3 gap-y-2 rounded-md border border-warn-border bg-warn-soft px-3 py-2 text-warn"
    >
      <Icon name="alert-triangle" size={15} className="mt-[2px] shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{t('errors.runTitle')}</p>
        <p className="text-xs leading-5">
          {runError.kind === 'http'
            ? t('errors.http', { status: runError.status ?? '—' })
            : runError.kind === 'invalid'
              ? t('errors.invalid')
              : t('errors.runBody')}
        </p>
      </div>
      <button
        type="button"
        className="rounded border border-current px-2 py-1 text-xs font-medium hover:bg-warn-soft"
        onClick={retry}
      >
        {t('errors.retry')}
      </button>
    </div>
  );
}

export default function App() {
  const defaults = useCaseStore((state) => state.defaults);
  const defaultsLoading = useCaseStore((state) => state.defaultsLoading);
  const defaultsError = useCaseStore((state) => state.defaultsError);
  const result = useCaseStore((state) => state.result);
  const running = useCaseStore((state) => state.running);
  const slow = useCaseStore((state) => state.slow);
  const runError = useCaseStore((state) => state.runError);
  const initialized = useCaseStore((state) => state.initialized);
  const railOpen = useCaseStore((state) => state.railOpen);
  const setRailOpen = useCaseStore((state) => state.setRailOpen);
  const locale = useCaseStore((state) => state.locale);
  const theme = useCaseStore((state) => state.theme);
  const preset = useCaseStore((state) => state.preset);
  const financing = useCaseStore((state) => state.financing);
  const priceScenario = useCaseStore((state) => state.priceScenario);
  const targetPrice = useCaseStore((state) => state.targetPrice);
  const overrides = useCaseStore((state) => state.overrides);
  const init = useCaseStore((state) => state.init);
  const retry = useCaseStore((state) => state.retry);
  const { t } = useTranslation();
  const isMobile = useMediaQuery('(max-width: 767px)');

  useEffect(() => {
    void init();
    // Initial boot only; retries are explicit via the designed error state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void i18n.changeLanguage(locale);
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!initialized || !defaults) return;
    const timer = window.setTimeout(() => {
      syncUrl({ preset, financing, priceScenario, targetPrice, overrides });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [initialized, defaults, preset, financing, priceScenario, targetPrice, overrides]);

  const showFullError = defaultsError && !defaults;
  const canRenderWorkspace = Boolean(result);

  return (
    <>
      <PrintSummary />
      <div className="app-screen flex min-h-screen flex-col">
        <a href="#main-content" className="skip-link">
          {t('app.skip')}
        </a>
        <div className="sticky top-0 z-40">
          <Banner />
          <CaseBar />
          <BusyStrip slow={slow} />
        </div>

        <main id="main-content" tabIndex={-1} className="shell flex-1 py-4">
          {showFullError ? (
            <ErrorState
              failure={defaultsError}
              onRetry={() => void retry()}
              title={t('errors.defaultsTitle')}
            />
          ) : !defaults ? (
            <LoadingSkeleton />
          ) : isMobile ? (
            <div className="space-y-4">
              <RunErrorStrip />
              {result ? (
                <div className={running ? 'opacity-60 transition-opacity' : ''} aria-busy={running}>
                  <MobileSummary />
                </div>
              ) : runError ? (
                <ErrorState
                  failure={runError}
                  onRetry={retry}
                  title={t('errors.runTitle')}
                />
              ) : (
                <LoadingSkeleton />
              )}
            </div>
          ) : (
            <div className="flex items-start gap-4">
              {railOpen ? (
                <aside className="hidden w-[336px] shrink-0 md:block">
                  <InputRail />
                </aside>
              ) : (
                <aside className="hidden w-9 shrink-0 md:block">
                  <button
                    type="button"
                    className="flex w-9 flex-col items-center gap-1 rounded-md border border-line bg-surface px-1 py-2 text-muted hover:bg-surface-2 hover:text-ink"
                    onClick={() => setRailOpen(true)}
                    aria-label={t('casebar.expandRail')}
                    title={t('casebar.expandRail')}
                  >
                    <Icon name="chevron-right" size={15} />
                    <span className="text-[10px] [writing-mode:vertical-rl]">{t('rail.title')}</span>
                  </button>
                </aside>
              )}

              <section className="min-w-0 flex-1 space-y-3" aria-busy={running}>
                {runError && result ? <RunErrorStrip /> : null}
                {canRenderWorkspace ? (
                  <div className={running ? 'space-y-3 opacity-60 transition-opacity' : 'space-y-3'}>
                    <KpiStrip />
                    <div id="workspace-tabs">
                      <Tabs />
                    </div>
                    <div className="pt-1">
                      <ActiveView />
                    </div>
                  </div>
                ) : runError ? (
                  <ErrorState
                    failure={runError}
                    onRetry={retry}
                    title={t('errors.runTitle')}
                    />
                ) : (
                  <LoadingSkeleton />
                )}
                {defaultsLoading && defaults ? (
                  <p className="text-xs text-muted">{t('errors.staleNotice')}</p>
                ) : null}
              </section>
            </div>
          )}
        </main>
        <Footer />
        <Toast />
      </div>
    </>
  );
}
