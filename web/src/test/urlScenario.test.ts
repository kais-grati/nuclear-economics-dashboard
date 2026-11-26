import { describe, expect, it } from 'vitest';
import { buildSearchParams, parseUrlState } from '../lib/urlState';
import { buildScenario, parseScenario, validateScenarioAgainstDefaults } from '../lib/scenario';
import { fixtureDefaults } from './fixtures/case';

describe('URL case state', () => {
  it('parses preset, financing, price scenario, target and overrides', () => {
    const parsed = parseUrlState(
      '?preset=large_lwr&financing=merchant&price=central&target=90&o.overnight_cost_eur_kw=4200&o.bad=NaN',
    );
    expect(parsed.preset).toBe('large_lwr');
    expect(parsed.financing).toBe('merchant');
    expect(parsed.priceScenario).toBe('central');
    expect(parsed.targetPrice).toBe(90);
    expect(parsed.overrides).toEqual({ overnight_cost_eur_kw: 4200 });
  });

  it('round-trips through URLSearchParams', () => {
    const params = buildSearchParams({
      preset: 'large_lwr',
      financing: 'merchant',
      priceScenario: 'central',
      targetPrice: 90,
      overrides: { capacity_factor: 0.9 },
    });
    const parsed = parseUrlState(params.toString());
    expect(parsed).toMatchObject({
      preset: 'large_lwr',
      financing: 'merchant',
      priceScenario: 'central',
      targetPrice: 90,
      overrides: { capacity_factor: 0.9 },
    });
  });
});

describe('scenario files', () => {
  const payload = {
    preset: 'large_lwr',
    financing: 'merchant',
    priceScenario: 'base',
    targetPrice: 90,
    overrides: { capacity_factor: 0.9 },
  };

  it('builds and parses the v1 scenario wrapper', () => {
    const built = buildScenario(payload);
    const parsed = parseScenario(JSON.stringify(built));
    expect(parsed).toEqual(payload);
  });

  it('accepts a bare case payload and validates against defaults', () => {
    const parsed = parseScenario(
      JSON.stringify({
        preset: 'large_lwr',
        financing: 'merchant',
        price_scenario: 'base',
        overrides: { capacity_factor: 0.9 },
      }),
    );
    const validated = validateScenarioAgainstDefaults(parsed, fixtureDefaults);
    expect(validated.overrides).toEqual({ capacity_factor: 0.9 });
  });

  it('rejects invalid targets, unknown inputs and out-of-range values', () => {
    expect(() =>
      parseScenario(
        JSON.stringify({
          schema: 'nuclear-italia-scenario/v1',
          case: { ...payload, target_price_eur_mwh: -1 },
          overrides: {},
        }),
      ),
    ).toThrow();
    expect(() =>
      parseScenario(JSON.stringify({ schema: 'nuclear-italia-scenario/v1', case: payload, overrides: { nope: 1 } })),
    ).not.toThrow();
    const parsed = parseScenario(
      JSON.stringify({
        schema: 'nuclear-italia-scenario/v1',
        case: { preset: 'large_lwr', financing: 'merchant', price_scenario: 'base' },
        overrides: { nope: 1 },
      }),
    );
    expect(() => validateScenarioAgainstDefaults(parsed, fixtureDefaults)).toThrow();
    const outOfRange = parseScenario(
      JSON.stringify({
        schema: 'nuclear-italia-scenario/v1',
        case: { preset: 'large_lwr', financing: 'merchant', price_scenario: 'base' },
        overrides: { capacity_factor: 4 },
      }),
    );
    expect(() => validateScenarioAgainstDefaults(outOfRange, fixtureDefaults)).toThrow();
  });
});
