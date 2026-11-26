import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { TAB_KEYS, useCaseStore, type TabKey } from '../stores/useCaseStore';

const tabLabels: Record<TabKey, string> = {
  overview: 'tabs.overview',
  breakeven: 'tabs.breakeven',
  risk: 'tabs.risk',
  compare: 'tabs.compare',
  credibility: 'tabs.credibility',
  methods: 'tabs.methods',
};

export function Tabs() {
  const { t } = useTranslation();
  const activeTab = useCaseStore((state) => state.activeTab);
  const setActiveTab = useCaseStore((state) => state.setActiveTab);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  const focusTab = (tab: TabKey) => {
    setActiveTab(tab);
    refs.current[tab]?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const index = TAB_KEYS.indexOf(activeTab);
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      focusTab(TAB_KEYS[(index + 1) % TAB_KEYS.length]);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      focusTab(TAB_KEYS[(index - 1 + TAB_KEYS.length) % TAB_KEYS.length]);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusTab(TAB_KEYS[0]);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusTab(TAB_KEYS[TAB_KEYS.length - 1]);
    }
  };

  return (
    <div className="border-b border-line">
      <div
        role="tablist"
        aria-label={t('a11y.tabs')}
        className="scroll-x flex items-stretch gap-0"
        onKeyDown={onKeyDown}
      >
        {TAB_KEYS.map((tab) => {
          const selected = tab === activeTab;
          return (
            <button
              key={tab}
              ref={(node) => {
                refs.current[tab] = node;
              }}
              type="button"
              role="tab"
              id={`tab-${tab}`}
              aria-selected={selected}
              aria-controls={`panel-${tab}`}
              tabIndex={selected ? 0 : -1}
              className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                selected
                  ? 'border-accent text-ink'
                  : 'border-transparent text-muted hover:border-line-strong hover:text-ink'
              }`}
              onClick={() => setActiveTab(tab)}
            >
              {t(tabLabels[tab])}
            </button>
          );
        })}
      </div>
    </div>
  );
}
