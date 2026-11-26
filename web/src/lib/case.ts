import type {
  BreakevenItem,
  DefaultsResponse,
  InputSpec,
  RunResponse,
} from '../api/types';

export type InputGroupId = 'project' | 'cost' | 'operations' | 'financing' | 'market' | 'site';

export const INPUT_GROUPS: { id: InputGroupId; apiGroups: InputSpec['group'][] }[] = [
  { id: 'project', apiGroups: ['project'] },
  { id: 'cost', apiGroups: ['cost', 'schedule'] },
  { id: 'operations', apiGroups: ['operations'] },
  { id: 'financing', apiGroups: ['financing'] },
  { id: 'market', apiGroups: ['market'] },
  { id: 'site', apiGroups: ['site'] },
];

export function resolveInputs(
  preset: string,
  defaults: DefaultsResponse | null,
  result: RunResponse | null,
): InputSpec[] {
  if (result && result.case.preset === preset && result.resolved.inputs.length > 0) {
    return result.resolved.inputs;
  }
  return defaults?.inputs ?? [];
}

export function inputsForGroup(inputs: InputSpec[], group: InputGroupId): InputSpec[] {
  const def = INPUT_GROUPS.find((item) => item.id === group);
  if (!def) return [];
  return inputs.filter((input) => def.apiGroups.includes(input.group));
}

const BREAKEVEN_ALIASES: Record<string, string[]> = {
  wacc: ['wacc', 'discount_rate'],
  discount_rate: ['discount_rate', 'wacc'],
  overnight_cost: ['overnight_cost_eur_kw', 'overnight_cost'],
  overnight_cost_eur_kw: ['overnight_cost_eur_kw', 'overnight_cost'],
  build_time: ['build_time_years', 'build_time'],
  build_time_years: ['build_time_years', 'build_time'],
  capacity_factor: ['capacity_factor'],
  licensing_time: ['licensing_time_years'],
  licensing_time_years: ['licensing_time_years'],
  target_price: ['target_price_eur_mwh'],
  target_price_eur_mwh: ['target_price_eur_mwh'],
  fixed_om: ['fixed_om_eur_kw_yr'],
  fixed_om_eur_kw_yr: ['fixed_om_eur_kw_yr'],
  variable_om: ['variable_om_eur_mwh'],
  variable_om_eur_mwh: ['variable_om_eur_mwh'],
  fuel: ['fuel_eur_mwh'],
  fuel_eur_mwh: ['fuel_eur_mwh'],
};

export type CurrentValue = {
  value: number;
  unit: string;
  source: 'resolved' | 'input';
  input?: InputSpec;
};

export function currentValueForBreakeven(
  item: BreakevenItem,
  result: RunResponse,
  inputs: InputSpec[],
): CurrentValue | null {
  const keys = BREAKEVEN_ALIASES[item.driver] ?? [item.driver];
  const resolved = result.resolved as unknown as Record<string, unknown>;
  for (const key of keys) {
    const candidate = resolved[key];
    if (typeof candidate === 'number' && Number.isFinite(candidate)) {
      return {
        value: candidate,
        unit: item.unit,
        source: 'resolved',
        input: inputs.find((input) => input.key === key),
      };
    }
    const input = inputs.find((candidateInput) => candidateInput.key === key);
    if (input && Number.isFinite(input.value)) {
      return { value: input.value, unit: input.unit, source: 'input', input };
    }
  }
  return null;
}

export function findInputDistribution(
  item: BreakevenItem,
  inputs: InputSpec[],
): InputSpec | null {
  const keys = BREAKEVEN_ALIASES[item.driver] ?? [item.driver];
  for (const key of keys) {
    const input = inputs.find((candidate) => candidate.key === key);
    if (input?.distribution) return input;
  }
  return inputs.find((input) => input.key === item.driver) ?? null;
}

export function knownInputKeys(defaults: DefaultsResponse | null): string[] {
  return defaults?.inputs.map((input) => input.key) ?? [];
}

export function hasPlaceholderInput(inputs: InputSpec[]): boolean {
  return inputs.some((input) => input.status === 'placeholder');
}
