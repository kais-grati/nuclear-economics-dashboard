import { act, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { Banner } from '../components/Banner';
import { KpiStrip } from '../components/KpiStrip';
import { InputRow } from '../components/InputRow';
import { Tabs } from '../components/Tabs';
import { useCaseStore } from '../stores/useCaseStore';
import { fixtureDefaults, fixtureResult } from './fixtures/case';
import type { InputSpec } from '../api/types';

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <main>
      <h1>Screening</h1>
      <h2>Indicatori</h2>
      {children}
    </main>
  );
}

beforeEach(() => {
  useCaseStore.setState({
    defaults: fixtureDefaults,
    result: fixtureResult,
    locale: 'it',
    theme: 'light',
    activeTab: 'overview',
    overrides: {},
    targetPrice: 75,
    running: false,
    runError: null,
    defaultsLoading: false,
    defaultsError: null,
    notice: null,
  });
});

describe('Banner', () => {
  it('always states the conditional screening disclaimer and cannot be dismissed', async () => {
    const { container } = render(
      <Wrapper>
        <Banner />
      </Wrapper>,
    );
    expect(
      screen.getByText(
        'Assume autorizzazione senza vincoli e stabilità politica. I risultati sono stime condizionali di screening, non previsioni.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('KPI strip', () => {
  it('shows ranges, units, fraction percentages and confidence flags', async () => {
    const { container } = render(
      <Wrapper>
        <KpiStrip />
      </Wrapper>,
    );
    expect(screen.getByText('LCOE')).toBeInTheDocument();
    expect(screen.getByText('VAN')).toBeInTheDocument();
    expect(screen.getByText('TIR')).toBeInTheDocument();
    expect(screen.getByText('65,3')).toBeInTheDocument();
    expect(screen.getByText('5,44')).toBeInTheDocument();
    expect(screen.getByText('Bassa confidenza dei dati')).toBeInTheDocument();
    expect(screen.getByText('Campione ridotto')).toBeInTheDocument();
    expect(screen.getByText(/P10 59,4 – P90 203/)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('Input row', () => {
  const percentInput: InputSpec = fixtureDefaults.inputs.find(
    (input) => input.key === 'capacity_factor',
  ) as InputSpec;

  it('shows percentage inputs in percent with a reset control when changed', async () => {
    const onReset = vi.fn();
    const onCommit = vi.fn();
    const { container } = render(
      <Wrapper>
        <InputRow
          input={percentInput}
          defaultValue={0.9}
          value={0.84}
          locale="it"
          priceYear={2026}
          currency="EUR"
          changed
          onCommit={onCommit}
          onReset={onReset}
        />
      </Wrapper>,
    );
    expect(screen.getByText('Fattore di capacità')).toBeInTheDocument();
    expect(screen.getByRole('spinbutton')).toHaveValue('84');
    expect(screen.getAllByText('%').length).toBeGreaterThan(0);
    await userEvent.click(
      screen.getByRole('button', { name: /Ripristina Fattore di capacità/ }),
    );
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('does not percent-format a dimensionless factor with display=number', () => {
    const factor: InputSpec = {
      ...percentInput,
      key: 'siting_multiplier',
      unit: 'fraction',
      display: 'number',
      label: { it: 'Moltiplicatore di sito', en: 'Siting multiplier' },
      value: 1.05,
      default_value: 1,
    };
    render(
      <Wrapper>
        <InputRow
          input={factor}
          defaultValue={1}
          value={1.05}
          locale="it"
          priceYear={2026}
          currency="EUR"
          changed
          onCommit={() => undefined}
          onReset={() => undefined}
        />
      </Wrapper>,
    );
    expect(screen.getByText('frazione')).toBeInTheDocument();
    expect(screen.queryByText('%')).not.toBeInTheDocument();
  });

  it('opens provenance on keyboard focus with source, date and URL', async () => {
    render(
      <Wrapper>
        <InputRow
          input={percentInput}
          defaultValue={0.9}
          value={0.9}
          locale="it"
          priceYear={2026}
          currency="EUR"
          changed={false}
          onCommit={() => undefined}
          onReset={() => undefined}
        />
      </Wrapper>,
    );
    const trigger = screen.getByRole('button', { name: /Fonte di Fattore di capacità/ });
    act(() => trigger.focus());
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Fixture tecnico di test/)).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', 'https://example.org/source');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Tabs', () => {
  it('supports arrow-key navigation with roving tab index', async () => {
    render(
      <Wrapper>
        <Tabs />
      </Wrapper>,
    );
    const overview = screen.getByRole('tab', { name: 'Panoramica' });
    overview.focus();
    await userEvent.keyboard('{ArrowRight}');
    const breakeven = screen.getByRole('tab', { name: 'Break-even' });
    expect(breakeven).toHaveAttribute('aria-selected', 'true');
    expect(breakeven).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Metodi' })).toHaveAttribute('aria-selected', 'true');
  });
});
