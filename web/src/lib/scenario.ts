import type { Case, DefaultsResponse } from '../api/types';

export const SCENARIO_SCHEMA = 'nuclear-italia-scenario/v1';

export type ScenarioFile = {
  schema: typeof SCENARIO_SCHEMA;
  saved_at: string;
  disclaimer?: string;
  case: Case;
  overrides: Record<string, number>;
};

export type ScenarioPayload = {
  preset: string;
  financing: string;
  priceScenario: string;
  targetPrice: number | null;
  overrides: Record<string, number>;
  disclaimer?: string;
};

export function buildScenario(payload: ScenarioPayload): ScenarioFile {
  return {
    schema: SCENARIO_SCHEMA,
    saved_at: new Date().toISOString(),
    ...(payload.disclaimer ? { disclaimer: payload.disclaimer } : {}),
    case: {
      preset: payload.preset,
      financing: payload.financing,
      price_scenario: payload.priceScenario,
      target_price_eur_mwh: payload.targetPrice,
    },
    overrides: { ...payload.overrides },
  };
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringField(value: unknown, name: string): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 200) {
    throw new ScenarioParseError('scenarioInvalid', name);
  }
  return value;
}

export class ScenarioParseError extends Error {
  code: string;
  detail?: string;
  constructor(code: string, detail?: string) {
    super(code);
    this.name = 'ScenarioParseError';
    this.code = code;
    this.detail = detail;
  }
}

/**
 * Accepts the current wrapper shape as well as a bare API Case + overrides file.
 * Validation against the loaded defaults (preset/financing/price IDs, input
 * bounds) happens in the store.
 */
export function parseScenario(text: string): ScenarioPayload {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ScenarioParseError('scenarioInvalid', 'JSON');
  }
  if (!isRecord(raw)) throw new ScenarioParseError('scenarioInvalid');

  if ('schema' in raw && raw.schema !== SCENARIO_SCHEMA) {
    throw new ScenarioParseError('scenarioInvalid', 'schema');
  }

  const caseRaw = isRecord(raw.case) ? raw.case : raw;
  const overridesRaw = isRecord(raw.overrides) ? raw.overrides : {};

  const preset = stringField(caseRaw.preset, 'preset');
  const financing = stringField(caseRaw.financing, 'financing');
  const priceScenario = stringField(
    caseRaw.price_scenario ?? caseRaw.priceScenario ?? caseRaw.price,
    'price_scenario',
  );

  let targetPrice: number | null = null;
  const targetRaw = caseRaw.target_price_eur_mwh ?? caseRaw.targetPrice ?? null;
  if (targetRaw !== null && targetRaw !== undefined) {
    if (typeof targetRaw !== 'number' || !Number.isFinite(targetRaw) || targetRaw <= 0) {
      throw new ScenarioParseError('scenarioTarget');
    }
    targetPrice = targetRaw;
  }

  const overrides: Record<string, number> = {};
  for (const [key, value] of Object.entries(overridesRaw)) {
    if (!key || key.length > 200) continue;
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new ScenarioParseError('scenarioOverrideValue', key);
    }
    overrides[key] = value;
  }

  return { preset, financing, priceScenario, targetPrice, overrides };
}

/** Additional validation that requires the current defaults response. */
export function validateScenarioAgainstDefaults(
  payload: ScenarioPayload,
  defaults: DefaultsResponse,
): { overrides: Record<string, number> } {
  if (!defaults.presets.some((preset) => preset.id === payload.preset)) {
    throw new ScenarioParseError('scenarioPreset', payload.preset);
  }
  if (!defaults.financings.some((financing) => financing.id === payload.financing)) {
    throw new ScenarioParseError('scenarioFinancing', payload.financing);
  }
  if (!defaults.price_scenarios.some((scenario) => scenario.id === payload.priceScenario)) {
    throw new ScenarioParseError('scenarioPrice', payload.priceScenario);
  }
  if (
    payload.targetPrice !== null &&
    (!Number.isFinite(payload.targetPrice) || payload.targetPrice <= 0)
  ) {
    throw new ScenarioParseError('scenarioTarget');
  }
  const inputsByKey = new Map(defaults.inputs.map((input) => [input.key, input]));
  const validated: Record<string, number> = {};
  for (const [key, value] of Object.entries(payload.overrides)) {
    const input = inputsByKey.get(key);
    if (!input) throw new ScenarioParseError('scenarioOverrideKey', key);
    if (
      !Number.isFinite(value) ||
      value < input.min - Number.EPSILON ||
      value > input.max + Number.EPSILON
    ) {
      throw new ScenarioParseError('scenarioOverrideValue', key);
    }
    validated[key] = value;
  }
  return { overrides: validated };
}

export const SCENARIO_FILENAME = 'nucleare-italia-scenario.json';
