import type { Case } from '../api/types';

export type CaseUrlState = {
  preset?: string;
  financing?: string;
  priceScenario?: string;
  targetPrice?: number | null;
  overrides: Record<string, number>;
};

const MAX_STRING = 200;
const OVERRIDE_PREFIX = 'o.';

function safeString(value: string | null, max = MAX_STRING): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return undefined;
  return trimmed;
}

function safeNumber(value: string | null): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * Boot-time URL state. Overrides use `o.<input_key>=<raw value>`; monetary
 * amounts are encoded in API units (target price in EUR/MWh, percent inputs as
 * fractions). Unknown keys are retained here and filtered against defaults later.
 */
export function parseUrlState(search: string): CaseUrlState {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const overrides: Record<string, number> = {};
  for (const [key, value] of params.entries()) {
    if (!key.startsWith(OVERRIDE_PREFIX)) continue;
    const inputKey = key.slice(OVERRIDE_PREFIX.length);
    if (!inputKey || inputKey.length > MAX_STRING) continue;
    const parsed = safeNumber(value);
    if (parsed !== undefined) overrides[inputKey] = parsed;
  }
  const target = safeNumber(params.get('target'));
  return {
    preset: safeString(params.get('preset')),
    financing: safeString(params.get('financing')),
    priceScenario: safeString(params.get('price') ?? params.get('price_scenario')),
    targetPrice: target ?? null,
    overrides,
  };
}

export type UrlCaseInput = {
  preset: string;
  financing: string;
  priceScenario: string;
  targetPrice: number | null;
  overrides: Record<string, number>;
};

export function buildSearchParams(state: UrlCaseInput): URLSearchParams {
  const params = new URLSearchParams();
  if (state.preset) params.set('preset', state.preset);
  if (state.financing) params.set('financing', state.financing);
  if (state.priceScenario) params.set('price', state.priceScenario);
  if (state.targetPrice !== null && Number.isFinite(state.targetPrice)) {
    params.set('target', trimNumber(state.targetPrice));
  }
  for (const [key, value] of Object.entries(state.overrides).sort(([a], [b]) => a.localeCompare(b))) {
    if (Number.isFinite(value)) params.set(`${OVERRIDE_PREFIX}${key}`, trimNumber(value));
  }
  return params;
}

function trimNumber(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return String(Number(value.toPrecision(12)));
}

export function syncUrl(state: UrlCaseInput): void {
  if (typeof window === 'undefined') return;
  const params = buildSearchParams(state);
  const query = params.toString();
  const next = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (next !== current) {
    window.history.replaceState(null, '', next);
  }
}

export function buildShareUrl(state: UrlCaseInput): string {
  if (typeof window === 'undefined') return '';
  const params = buildSearchParams(state);
  const query = params.toString();
  return `${window.location.origin}${window.location.pathname}${query ? `?${query}` : ''}`;
}

export function caseFromState(state: UrlCaseInput): Case {
  return {
    preset: state.preset,
    financing: state.financing,
    price_scenario: state.priceScenario,
    target_price_eur_mwh: state.targetPrice,
  };
}

export function isKnownOverrideKey(key: string, knownKeys: Set<string>): boolean {
  return knownKeys.has(key);
}
