import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { InputSpec, SiteSummary } from '../api/types';
import { useCaseStore } from '../stores/useCaseStore';
import { INPUT_GROUPS, inputsForGroup, resolveInputs, type InputGroupId } from '../lib/case';
import { almostEqual, formatNumber } from '../lib/format';
import { Icon } from './Icon';
import { InputRow } from './InputRow';

const groupLabelKeys: Record<InputGroupId, string> = {
  project: 'groups.project',
  cost: 'groups.cost',
  operations: 'groups.operations',
  financing: 'groups.financing',
  market: 'groups.market',
  site: 'groups.site',
};

function mergeInputs(
  defaults: ReturnType<typeof useCaseStore.getState>['defaults'],
  result: ReturnType<typeof useCaseStore.getState>['result'],
  preset: string,
): InputSpec[] {
  const base = resolveInputs(preset, defaults, result);
  const seen = new Set(base.map((input) => input.key));
  const extras = (defaults?.inputs ?? []).filter((input) => !seen.has(input.key));
  if (extras.length === 0) return base;
  return [...base, ...extras];
}

function SiteContext({ sites }: { sites: SiteSummary[] }) {
  const { t } = useTranslation();
  const locale = useCaseStore((state) => state.locale);
  if (sites.length === 0) {
    return <p className="px-3 py-2 text-xs text-muted">{t('rail.siteNoData')}</p>;
  }
  const scoreRows: { key: keyof SiteSummary; label: string }[] = [
    { key: 'seismic_score', label: t('rail.seismic') },
    { key: 'cooling_score', label: t('rail.cooling') },
    { key: 'grid_score', label: t('rail.grid') },
    { key: 'population_score', label: t('rail.population') },
  ];
  return (
    <div className="px-3 pb-3">
      <p className="text-xs font-semibold text-ink">{t('rail.siteTitle')}</p>
      <p className="mb-2 mt-0.5 text-[11px] leading-4 text-muted">{t('rail.siteNote')}</p>
      <ul className="space-y-2">
        {sites.map((site) => (
          <li key={site.site_id} className="rounded border border-line bg-surface p-2" title={site.source}>
            <p className="text-[13px] font-medium text-ink">{site.name}</p>
            <p className="text-[11px] text-muted">{site.region}</p>
            <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
              {scoreRows.map((row) => {
                const value = site[row.key];
                return (
                  <div key={row.key} className="flex items-baseline justify-between gap-1">
                    <dt className="text-muted">{row.label}</dt>
                    <dd className="tabular-nums text-ink">
                      {typeof value === 'number'
                        ? formatNumber(value, locale, { maximumSignificantDigits: 3 })
                        : '—'}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function InputRail() {
  const { t } = useTranslation();
  const defaults = useCaseStore((state) => state.defaults);
  const defaultsLoading = useCaseStore((state) => state.defaultsLoading);
  const result = useCaseStore((state) => state.result);
  const preset = useCaseStore((state) => state.preset);
  const overrides = useCaseStore((state) => state.overrides);
  const locale = useCaseStore((state) => state.locale);
  const setOverride = useCaseStore((state) => state.setOverride);
  const resetOverride = useCaseStore((state) => state.resetOverride);
  const resetGroup = useCaseStore((state) => state.resetGroup);
  const resetAllOverrides = useCaseStore((state) => state.resetAllOverrides);
  const targetPrice = useCaseStore((state) => state.targetPrice);
  const setTargetPrice = useCaseStore((state) => state.setTargetPrice);
  const resetTargetPrice = useCaseStore((state) => state.resetTargetPrice);
  const setRailOpen = useCaseStore((state) => state.setRailOpen);
  const [openGroups, setOpenGroups] = useState<Record<InputGroupId, boolean>>({
    project: true,
    cost: true,
    operations: true,
    financing: true,
    market: true,
    site: false,
  });

  const inputs = mergeInputs(defaults, result, preset);
  const priceYear = result?.meta.price_year ?? defaults?.price_year ?? null;
  const currency = defaults?.currency ?? 'EUR';
  const placeholderCount = inputs.filter((input) => input.status === 'placeholder').length;
  const targetDefault =
    defaults?.simulation.default_target_price_eur_mwh ??
    inputs.find((input) => input.key === 'target_price_eur_mwh')?.default_value ??
    null;
  const targetChanged =
    targetPrice !== null &&
    targetDefault !== null &&
    !almostEqual(targetPrice, targetDefault, 1e-6);
  const changedKeys = inputs
    .filter((input) => {
      if (input.key === 'target_price_eur_mwh') return targetChanged;
      if (!(input.key in overrides)) return false;
      return !almostEqual(
        overrides[input.key],
        input.default_value,
        Math.max(Math.abs(input.step), 1e-9),
      );
    })
    .map((input) => input.key);
  const changedSet = new Set(changedKeys);
  const resetAll = () => {
    resetAllOverrides();
    if (targetChanged) resetTargetPrice();
  };
  const resetOneGroup = (groupInputs: InputSpec[]) => {
    resetGroup(groupInputs.map((input) => input.key));
    if (targetChanged && groupInputs.some((input) => input.key === 'target_price_eur_mwh')) {
      resetTargetPrice();
    }
  };

  return (
    <div className="hairline-card overflow-hidden">
      <div className="flex items-start justify-between gap-2 border-b border-line px-3 py-3">
        <div>
          <h2 className="text-base font-semibold text-ink">{t('rail.title')}</h2>
          <p className="mt-0.5 text-[11px] leading-4 text-muted">{t('rail.subtitle')}</p>
        </div>
        <div className="flex items-center gap-1">
          {changedKeys.length > 0 ? (
            <button
              type="button"
              className="rounded px-1.5 py-1 text-xs text-accent hover:bg-surface-2"
              onClick={resetAll}
            >
              {t('rail.resetAll')}
            </button>
          ) : null}
          <button
            type="button"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-muted hover:bg-surface-2 hover:text-ink"
            onClick={() => setRailOpen(false)}
            aria-label={t('casebar.collapseRail')}
            title={t('casebar.collapseRail')}
          >
            <Icon name="chevron-left" size={16} />
          </button>
        </div>
      </div>

      {placeholderCount > 0 ? (
        <div className="flex items-start gap-2 border-b border-warn-border bg-warn-soft px-3 py-2 text-warn">
          <Icon name="alert-triangle" size={14} className="mt-[2px] shrink-0" />
          <p className="text-[11px] leading-4">{t('rail.placeholderWarning')}</p>
        </div>
      ) : null}

      {inputs.length === 0 && defaultsLoading ? (
        <div className="space-y-2 p-3" aria-live="polite">
          <div className="skeleton h-4 w-2/3" />
          <div className="skeleton h-8 w-full" />
          <div className="skeleton h-4 w-1/2" />
        </div>
      ) : inputs.length === 0 ? (
        <p className="px-3 py-3 text-xs text-muted">{t('rail.noInputs')}</p>
      ) : (
        INPUT_GROUPS.map((group) => {
          const groupInputs = inputsForGroup(inputs, group.id);
          const siteScores = group.id === 'site' ? defaults?.sites ?? [] : [];
          const groupChanged = groupInputs.filter((input) => changedSet.has(input.key));
          const open = openGroups[group.id];
          if (groupInputs.length === 0 && siteScores.length === 0) {
            return null;
          }
          const panelId = `input-group-${group.id}`;
          return (
            <section key={group.id} className="border-b border-line last:border-b-0">
              <div className="flex items-center gap-1 bg-surface-2/60 pr-2">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-1.5 px-3 py-2 text-left"
                  aria-expanded={open}
                  aria-controls={panelId}
                  onClick={() =>
                    setOpenGroups((current) => ({ ...current, [group.id]: !current[group.id] }))
                  }
                >
                  <Icon name={open ? 'chevron-down' : 'chevron-right'} size={13} className="text-muted" />
                  <span className="text-xs font-semibold uppercase tracking-[0.04em] text-ink-2">
                    {t(groupLabelKeys[group.id])}
                  </span>
                  {groupChanged.length > 0 ? (
                    <span className="ml-1 rounded bg-accent-soft px-1 text-[10px] font-semibold text-accent">
                      {groupChanged.length}
                    </span>
                  ) : null}
                </button>
                {groupChanged.length > 0 ? (
                  <button
                    type="button"
                    className="rounded p-1 text-muted hover:bg-surface-3 hover:text-ink"
                    aria-label={t('rail.resetGroup', { group: t(groupLabelKeys[group.id]) })}
                    title={t('rail.resetGroup', { group: t(groupLabelKeys[group.id]) })}
                    onClick={() => resetOneGroup(groupInputs)}
                  >
                    <Icon name="reset" size={13} />
                  </button>
                ) : null}
              </div>
              {open ? (
                <div id={panelId}>
                  {groupInputs.map((input) => {
                    const isTarget = input.key === 'target_price_eur_mwh';
                    const value = isTarget ? targetPrice ?? input.value : overrides[input.key] ?? input.value;
                    const changed = changedSet.has(input.key);
                    return (
                      <InputRow
                        key={input.key}
                        input={input}
                        defaultValue={input.default_value}
                        value={value}
                        locale={locale}
                        priceYear={priceYear}
                        currency={currency}
                        changed={changed}
                        onCommit={(raw) =>
                          isTarget ? setTargetPrice(raw) : setOverride(input.key, raw)
                        }
                        onReset={() =>
                          isTarget ? resetTargetPrice() : resetOverride(input.key)
                        }
                      />
                    );
                  })}
                  {group.id === 'site' ? <SiteContext sites={siteScores} /> : null}
                  {groupInputs.length === 0 && siteScores.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-muted">{t('rail.noInputs')}</p>
                  ) : null}
                </div>
              ) : null}
            </section>
          );
        })
      )}
    </div>
  );
}
