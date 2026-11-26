import { create } from 'zustand';
import type { DefaultsResponse, Locale, RunResponse } from '../api/types';
import {
  failureFromError,
  getDefaults,
  runCase,
  type Failure,
} from '../api/client';
import { parseUrlState } from '../lib/urlState';
import {
  parseScenario,
  validateScenarioAgainstDefaults,
  ScenarioParseError,
} from '../lib/scenario';

export type Theme = 'light' | 'dark';
export type TabKey = 'overview' | 'breakeven' | 'risk' | 'compare' | 'credibility' | 'methods';
export type NoticeTone = 'info' | 'success' | 'error';

export type Notice = {
  id: number;
  tone: NoticeTone;
  code: string;
  params?: Record<string, string | number>;
};

export type ScenarioLoadResult =
  | { ok: true }
  | { ok: false; code: string; detail?: string };

const LOCALE_KEY = 'ni-locale';
const THEME_KEY = 'ni-theme';
const RAIL_KEY = 'ni-rail-open';

function readString(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeString(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable in private windows; preferences are optional.
  }
}

function initialLocale(): Locale {
  const stored = readString(LOCALE_KEY);
  return stored === 'en' || stored === 'it' ? stored : 'it';
}

function initialTheme(): Theme {
  const stored = readString(THEME_KEY);
  if (stored === 'dark' || stored === 'light') return stored;
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function initialRailOpen(): boolean {
  const stored = readString(RAIL_KEY);
  return stored === null ? true : stored === 'true';
}

const bootUrl = typeof window === 'undefined' ? { overrides: {} } : parseUrlState(window.location.search);

export type CaseStore = {
  defaults: DefaultsResponse | null;
  defaultsLoading: boolean;
  defaultsError: Failure | null;
  result: RunResponse | null;
  running: boolean;
  slow: boolean;
  runError: Failure | null;
  initialized: boolean;
  preset: string;
  financing: string;
  priceScenario: string;
  targetPrice: number | null;
  overrides: Record<string, number>;
  locale: Locale;
  theme: Theme;
  activeTab: TabKey;
  railOpen: boolean;
  notice: Notice | null;

  init: () => Promise<void>;
  selectPreset: (presetId: string) => Promise<void>;
  setFinancing: (id: string) => void;
  setPriceScenario: (id: string) => void;
  setTargetPrice: (value: number) => void;
  resetTargetPrice: () => void;
  setOverride: (key: string, value: number) => void;
  resetOverride: (key: string) => void;
  resetGroup: (keys: string[]) => void;
  resetAllOverrides: () => void;
  setLocale: (locale: Locale) => void;
  setTheme: (theme: Theme) => void;
  setActiveTab: (tab: TabKey) => void;
  setRailOpen: (open: boolean) => void;
  retry: () => void;
  runNow: () => void;
  loadScenarioFile: (text: string) => Promise<ScenarioLoadResult>;
  pushNotice: (tone: NoticeTone, code: string, params?: Notice['params']) => void;
  clearNotice: () => void;
};

let serial = 0;
let defaultsSeq = 0;
let runTimer: number | undefined;
let slowTimer: number | undefined;
let controller: AbortController | null = null;
let requestSeq = 0;
let noticeSeq = 0;

function clearTimers(): void {
  if (runTimer !== undefined) window.clearTimeout(runTimer);
  if (slowTimer !== undefined) window.clearTimeout(slowTimer);
  runTimer = undefined;
  slowTimer = undefined;
}

function defaultTarget(defaults: DefaultsResponse | null): number | null {
  return defaults?.simulation.default_target_price_eur_mwh ?? null;
}

function findInputSpec(
  defaults: DefaultsResponse | null,
  result: RunResponse | null,
  key: string,
) {
  return (
    defaults?.inputs.find((input) => input.key === key) ??
    result?.resolved.inputs.find((input) => input.key === key) ??
    null
  );
}

function compatibleId<T extends { id: string }>(items: T[], id: string | undefined): string {
  if (id && items.some((item) => item.id === id)) return id;
  return items[0]?.id ?? '';
}

export const useCaseStore = create<CaseStore>()((set, get) => {
  const pushNotice: CaseStore['pushNotice'] = (tone, code, params) => {
    noticeSeq += 1;
    set({ notice: { id: noticeSeq, tone, code, params } });
  };

  const executeRun = async (token: number): Promise<void> => {
    const state = get();
    if (token !== serial) return;
    const defaults = state.defaults;
    if (!defaults) return;
    const seq = ++requestSeq;
    controller?.abort();
    const localController = new AbortController();
    controller = localController;
    set({ running: true, runError: null });

    try {
      const response = await runCase(
        {
          case: {
            preset: state.preset,
            financing: state.financing,
            price_scenario: state.priceScenario,
            target_price_eur_mwh: state.targetPrice,
          },
          overrides: state.overrides,
          seed: defaults.simulation.seed,
          n_samples: defaults.simulation.default_samples,
          include_sensitivity: true,
          include_heatmaps: true,
        },
        localController.signal,
      );
      if (token !== serial || seq !== requestSeq) return;
      const prunedOverrides: Record<string, number> = {};
      for (const [key, value] of Object.entries(get().overrides)) {
        const spec = response.resolved.inputs.find((input) => input.key === key);
        const tolerance = spec ? Math.max(Math.abs(spec.step) * 0.001, 1e-9) : 0;
        if (!spec || Math.abs(value - spec.default_value) > tolerance) {
          prunedOverrides[key] = value;
        }
      }
      set({ result: response, running: false, slow: false, runError: null, overrides: prunedOverrides });
    } catch (error) {
      const failure = failureFromError(error);
      if (
        failure.kind === 'aborted' ||
        token !== serial ||
        seq !== requestSeq
      ) {
        return;
      }
      set({ running: false, slow: false, runError: failure });
    } finally {
      if (token === serial && seq === requestSeq) {
        if (slowTimer !== undefined) window.clearTimeout(slowTimer);
        slowTimer = undefined;
      }
    }
  };

  const scheduleRun = (delay = 150): void => {
    serial += 1;
    const token = serial;
    clearTimers();
    controller?.abort();
    controller = null;
    set({ running: true, slow: false, runError: null });
    slowTimer = window.setTimeout(() => {
      if (token === serial) set({ slow: true });
    }, 400);
    runTimer = window.setTimeout(() => {
      runTimer = undefined;
      void executeRun(token);
    }, delay);
  };

  const runNow = (): void => {
    serial += 1;
    const token = serial;
    clearTimers();
    controller?.abort();
    controller = null;
    set({ running: true, slow: false, runError: null });
    slowTimer = window.setTimeout(() => {
      if (token === serial) set({ slow: true });
    }, 400);
    void executeRun(token);
  };

  const sanitizeOverrides = (
    overrides: Record<string, number>,
    defaults: DefaultsResponse,
  ): Record<string, number> => {
    const known = new Set(defaults.inputs.map((input) => input.key));
    const result: Record<string, number> = {};
    for (const [key, value] of Object.entries(overrides)) {
      if (known.has(key) && Number.isFinite(value)) result[key] = value;
    }
    return result;
  };

  const init = async (): Promise<void> => {
    if (get().defaultsLoading) return;
    serial += 1;
    clearTimers();
    controller?.abort();
    set({ defaultsLoading: true, defaultsError: null });
    const wanted = get().preset || 'large_lwr';
    const candidates = wanted === 'large_lwr' ? [wanted] : [wanted, 'large_lwr'];
    let loaded: DefaultsResponse | null = null;
    let fallbackUsed = false;
    let lastFailure: Failure | null = null;

    for (const candidate of candidates) {
      try {
        loaded = await getDefaults(candidate);
        fallbackUsed = candidate !== wanted;
        break;
      } catch (error) {
        lastFailure = failureFromError(error);
        if (lastFailure.kind === 'aborted') return;
        const isMissing = lastFailure.kind === 'http' && lastFailure.status === 404;
        if (!isMissing) break;
      }
    }

    if (!loaded) {
      set({
        defaultsLoading: false,
        defaultsError: lastFailure ?? { kind: 'unknown' },
      });
      return;
    }

    const initialTargetRaw = get().targetPrice;
    const initialTarget =
      typeof initialTargetRaw === 'number' && Number.isFinite(initialTargetRaw) && initialTargetRaw > 0
        ? initialTargetRaw
        : defaultTarget(loaded);
    const financing = compatibleId(loaded.financings, get().financing);
    const priceScenario = compatibleId(loaded.price_scenarios, get().priceScenario);
    const overrides = sanitizeOverrides(get().overrides, loaded);

    set({
      defaults: loaded,
      defaultsLoading: false,
      defaultsError: null,
      preset: loaded.preset.id,
      financing,
      priceScenario,
      targetPrice: initialTarget,
      overrides,
      initialized: true,
    });

    if (fallbackUsed) {
      pushNotice('info', 'errors.fallbackNotice');
    }
    runNow();
  };

  const selectPreset = async (presetId: string): Promise<void> => {
    if (presetId === get().preset && get().defaults) return;
    defaultsSeq += 1;
    const token = defaultsSeq;
    clearTimers();
    controller?.abort();
    controller = null;
    set({ defaultsLoading: true });
    try {
      const defaults = await getDefaults(presetId);
      if (token !== defaultsSeq) return;
      const financing = compatibleId(defaults.financings, get().financing);
      const priceScenario = compatibleId(defaults.price_scenarios, get().priceScenario);
      set({
        defaults,
        preset: defaults.preset.id,
        financing,
        priceScenario,
        targetPrice: get().targetPrice ?? defaultTarget(defaults),
        overrides: {},
        defaultsLoading: false,
        defaultsError: null,
        initialized: true,
      });
      runNow();
    } catch (error) {
      const failure = failureFromError(error);
      if (failure.kind === 'aborted' || token !== defaultsSeq) return;
      set({ defaultsLoading: false });
      pushNotice('error', 'errors.defaultsTitle', {
        detail: failure.message ?? failure.kind,
      });
    }
  };

  return {
    defaults: null,
    defaultsLoading: false,
    defaultsError: null,
    result: null,
    running: false,
    slow: false,
    runError: null,
    initialized: false,
    preset: bootUrl.preset ?? 'large_lwr',
    financing: bootUrl.financing ?? '',
    priceScenario: bootUrl.priceScenario ?? '',
    targetPrice: bootUrl.targetPrice ?? null,
    overrides: bootUrl.overrides,
    locale: typeof window === 'undefined' ? 'it' : initialLocale(),
    theme: typeof window === 'undefined' ? 'light' : initialTheme(),
    activeTab: 'overview',
    railOpen: typeof window === 'undefined' ? true : initialRailOpen(),
    notice: null,

    init,
    selectPreset,

    setFinancing: (id) => {
      if (id === get().financing) return;
      set({ financing: id });
      if (get().defaults) scheduleRun();
    },
    setPriceScenario: (id) => {
      if (id === get().priceScenario) return;
      set({ priceScenario: id });
      if (get().defaults) scheduleRun();
    },
    setTargetPrice: (value) => {
      if (!Number.isFinite(value) || value <= 0) return;
      set({ targetPrice: value });
      if (get().defaults) scheduleRun();
    },
    resetTargetPrice: () => {
      const defaults = get().defaults;
      if (!defaults) return;
      set({ targetPrice: defaultTarget(defaults) });
      scheduleRun();
    },
    setOverride: (key, value) => {
      if (!Number.isFinite(value)) return;
      const defaults = get().defaults;
      const spec = defaults?.inputs.find((input) => input.key === key);
      const next = { ...get().overrides };
      const atDefault =
        spec && Math.abs(value - spec.default_value) <= Math.max(spec.step * 0.001, 1e-9);
      if (atDefault && !(key in next)) return;
      next[key] = value;
      set({ overrides: next });
      if (defaults) scheduleRun();
    },
    resetOverride: (key) => {
      if (!(key in get().overrides)) return;
      const spec = findInputSpec(get().defaults, get().result, key);
      if (!spec) return;
      set({ overrides: { ...get().overrides, [key]: spec.default_value } });
      scheduleRun();
    },
    resetGroup: (keys) => {
      const defaults = get().defaults;
      if (!defaults) return;
      const next = { ...get().overrides };
      let changed = false;
      for (const key of keys) {
        if (!(key in next)) continue;
        const spec = findInputSpec(defaults, get().result, key);
        if (!spec) continue;
        next[key] = spec.default_value;
        changed = true;
      }
      if (!changed) return;
      set({ overrides: next });
      scheduleRun();
    },
    resetAllOverrides: () => {
      const defaults = get().defaults;
      if (!defaults) return;
      const next = { ...get().overrides };
      let changed = false;
      for (const key of Object.keys(next)) {
        const spec = findInputSpec(defaults, get().result, key);
        if (!spec) {
          delete next[key];
          continue;
        }
        next[key] = spec.default_value;
        changed = true;
      }
      if (!changed) {
        set({ overrides: next });
        return;
      }
      set({ overrides: next });
      scheduleRun();
    },
    setLocale: (locale) => {
      writeString(LOCALE_KEY, locale);
      set({ locale });
    },
    setTheme: (theme) => {
      writeString(THEME_KEY, theme);
      set({ theme });
    },
    setActiveTab: (activeTab) => set({ activeTab }),
    setRailOpen: (open) => {
      writeString(RAIL_KEY, String(open));
      set({ railOpen: open });
    },
    retry: () => {
      if (!get().defaults) {
        void init();
      } else {
        runNow();
      }
    },
    runNow,
    loadScenarioFile: async (text) => {
      let payload;
      try {
        payload = parseScenario(text);
      } catch (error) {
        if (error instanceof ScenarioParseError) {
          return { ok: false, code: error.code, detail: error.detail };
        }
        return { ok: false, code: 'scenarioInvalid' };
      }
      const currentPreset = get().preset;
      let defaults = get().defaults;
      try {
        if (!defaults || payload.preset !== currentPreset) {
          defaults = await getDefaults(payload.preset);
        }
        const { overrides } = validateScenarioAgainstDefaults(payload, defaults);
        if (!defaults.presets.some((preset) => preset.id === payload.preset)) {
          return { ok: false, code: 'scenarioPreset' };
        }
        serial += 1;
        clearTimers();
        controller?.abort();
        controller = null;
        set({
          defaults,
          preset: payload.preset,
          financing: payload.financing,
          priceScenario: payload.priceScenario,
          targetPrice: payload.targetPrice ?? defaultTarget(defaults),
          overrides,
          defaultsLoading: false,
          defaultsError: null,
          initialized: true,
          result: get().result,
        });
        runNow();
        return { ok: true };
      } catch (error) {
        if (error instanceof ScenarioParseError) {
          return { ok: false, code: error.code, detail: error.detail };
        }
        const failure = failureFromError(error);
        return {
          ok: false,
          code: 'scenarioInvalid',
          detail: failure.message ?? failure.kind,
        };
      }
    },
    pushNotice,
    clearNotice: () => set({ notice: null }),
  };
});

export const TAB_KEYS: TabKey[] = [
  'overview',
  'breakeven',
  'risk',
  'compare',
  'credibility',
  'methods',
];
