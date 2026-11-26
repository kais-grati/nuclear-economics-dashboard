import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useCaseStore } from '../stores/useCaseStore';
import { formatInteger, formatNumber } from '../lib/format';
import { Icon } from '../components/Icon';

function Frac({ num, den }: { num: ReactNode; den: ReactNode }) {
  return (
    <span className="frac">
      <span className="num">{num}</span>
      <span className="den">{den}</span>
    </span>
  );
}

function Sum({ from, to, children }: { from: ReactNode; to: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center align-middle">
      <span className="eq-fn text-[21px] leading-none">Σ</span>
      <span className="flex flex-col text-[10px] leading-[11px]">
        <span>{to}</span>
        <span>{from}</span>
      </span>
      <span className="ml-1">{children}</span>
    </span>
  );
}

function Equation({ label, aria, children }: { label: string; aria: string; children: ReactNode }) {
  return (
    <div className="equation" role="math" aria-label={aria}>
      <span className="sr-only">{aria}</span>
      <span aria-hidden="true" className="flex flex-wrap items-center gap-x-1 gap-y-2 text-[16px]">
        {children}
      </span>
      <span className="eq-note ml-auto self-end">{label}</span>
    </div>
  );
}

function MethodSection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="hairline-card p-4" aria-labelledby={id}>
      <h2 id={id} className="text-base font-semibold text-ink">
        {title}
      </h2>
      <div className="mt-2 space-y-2 text-sm leading-6 text-ink-2">{children}</div>
    </section>
  );
}

export function MethodsView() {
  const { t } = useTranslation();
  const defaults = useCaseStore((state) => state.defaults);
  const result = useCaseStore((state) => state.result);
  const locale = useCaseStore((state) => state.locale);
  const sim = defaults?.simulation;
  const engine = result?.meta.engine_version ?? defaults?.engine_version ?? '—';
  const dataVersion = result?.meta.data_version ?? defaults?.data_version ?? '—';
  const priceYear = result?.meta.price_year ?? defaults?.price_year ?? '—';
  const currency = defaults?.currency ?? 'EUR';

  const variableList: [string, string][] = [
    ['LCOE', t('methods.varLcoe')],
    ['NPV', t('methods.varNpv')],
    ['C_t', t('methods.varCapex')],
    ['O_t', t('methods.varOpex')],
    ['E_t', t('methods.varEnergy')],
    ['r', t('methods.varRate')],
    ['rₘ', t('methods.varMonths')],
    ['CF_t', t('methods.varCashflow')],
    ['WACC', t('methods.varWacc')],
    ['w_d', t('methods.varDebtShare')],
    ['r_d', t('methods.varCostDebt')],
    ['r_e', t('methods.varCostEquity')],
    ['τ', t('methods.varTax')],
    ['PF', t('methods.varPeak')],
    ['Cash_t', t('methods.varCumulative')],
    ['AC', t('methods.varAbatement')],
    ['ΔEF', t('methods.varEmissionDiff')],
    ['λ', t('methods.varLambda')],
  ];

  return (
    <div
      role="tabpanel"
      id="panel-methods"
      aria-labelledby="tab-methods"
      tabIndex={0}
      className="max-w-[1100px] space-y-4 focus-visible:outline-none"
    >
      <p className="text-sm leading-6 text-muted">{t('methods.intro')}</p>
      <div className="hairline-card flex items-start gap-2 border-accent bg-accent-soft p-4 text-accent">
        <Icon name="shield" size={18} className="mt-[1px] shrink-0" />
        <p className="text-sm font-medium leading-5">{t('methods.noMl')}</p>
      </div>

      <MethodSection id="method-lcoe" title={t('methods.lcoeTitle')}>
        <p>{t('methods.lcoeBody')}</p>
        <Equation
          label={t('methods.equationLabel')}
          aria="LCOE equals the sum over t of capex plus opex plus fuel plus decommissioning in period t divided by one plus the monthly rate to the power 12t, all divided by the sum over t of energy in period t divided by one plus the monthly rate to the power 12t."
        >
          <span className="eq-fn">LCOE</span>
          <span>=</span>
          <Frac
            num={
              <Sum from="t = 0" to="T">
                <Frac
                  num={
                    <>
                      C<sub>t</sub> + O<sub>t</sub> + F<sub>t</sub> + D<sub>t</sub>
                    </>
                  }
                  den={
                    <>
                      (1 + r<sub>m</sub>)<sup>12t</sup>
                    </>
                  }
                />
              </Sum>
            }
            den={
              <Sum from="t = 0" to="T">
                <Frac
                  num={
                    <>
                      E<sub>t</sub>
                    </>
                  }
                  den={
                    <>
                      (1 + r<sub>m</sub>)<sup>12t</sup>
                    </>
                  }
                />
              </Sum>
            }
          />
        </Equation>
        <Equation
          label={t('methods.monthlyTitle')}
          aria="Monthly rate equals one plus the annual real rate to the power one twelfth, minus one."
        >
          r<sub>m</sub> = (1 + r)<sup>1/12</sup> − 1
        </Equation>
      </MethodSection>

      <div className="grid gap-4 lg:grid-cols-2">
        <MethodSection id="method-npv" title={t('methods.npvTitle')}>
          <p>{t('methods.npvBody')}</p>
          <Equation
            label={t('methods.equationLabel')}
            aria="NPV equals the sum over t of net cash flow in period t divided by one plus the monthly rate to the power 12t."
          >
            <span className="eq-fn">NPV</span>
            <span>=</span>
            <Sum from="t = 0" to="T">
              <Frac
                num={
                  <>
                    CF<sub>t</sub>
                  </>
                }
                den={
                  <>
                    (1 + r<sub>m</sub>)<sup>12t</sup>
                  </>
                }
              />
            </Sum>
          </Equation>
        </MethodSection>

        <MethodSection id="method-irr" title={t('methods.irrTitle')}>
          <p>{t('methods.irrBody')}</p>
          <Equation
            label={t('methods.equationLabel')}
            aria="IRR is the rate at which NPV of the project cash flows equals zero."
          >
            <span className="eq-fn">NPV</span>(r) = 0 <span className="mx-2">⇒</span> r = IRR
          </Equation>
        </MethodSection>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <MethodSection id="method-peak" title={t('methods.peakTitle')}>
          <p>{t('methods.peakBody')}</p>
          <Equation
            label={t('methods.equationLabel')}
            aria="Peak funding equals the negative of the minimum over t of cumulative cash position, floored at zero."
          >
            PF = max(0, −min<sub>t</sub> Cash<sub>t</sub>)
          </Equation>
        </MethodSection>

        <MethodSection id="method-wacc" title={t('methods.waccTitle')}>
          <p>{t('methods.waccBody')}</p>
          <Equation
            label={t('methods.equationLabel')}
            aria="WACC equals debt share times cost of debt times one minus tax rate, plus one minus debt share times cost of equity."
          >
            WACC = w<sub>d</sub> · r<sub>d</sub> · (1 − τ) + (1 − w<sub>d</sub>) · r<sub>e</sub>
            <span className="eq-note">τ = 0</span>
          </Equation>
        </MethodSection>
      </div>

      <MethodSection id="method-abatement" title={t('methods.abatementTitle')}>
        <p>{t('methods.abatementBody')}</p>
        <Equation
          label={t('methods.equationLabel')}
          aria="Abatement cost equals the nuclear LCOE minus the alternative LCOE, divided by the alternative emission factor minus the nuclear emission factor."
        >
          AC =
          <Frac
            num={
              <>
                LCOE<sub>nuclear</sub> − LCOE<sub>alt</sub>
              </>
            }
            den={
              <>
                EF<sub>alt</sub> − EF<sub>nuclear</sub>
              </>
            }
          />
        </Equation>
      </MethodSection>

      <div className="grid gap-4 lg:grid-cols-2">
        <MethodSection id="method-breakeven" title={t('methods.breakevenTitle')}>
          <p>{t('methods.breakevenBody')}</p>
          <Equation
            label={t('methods.equationLabel')}
            aria="For each driver theta, solve NPV of theta with other inputs fixed at their current case values, set equal to zero. The break-even theta star yields a percentile F of theta star in the reference distribution."
          >
            NPV(θ; x<sub>−θ</sub>) = 0 <span className="mx-2">⇒</span> θ*,{' '}
            <span className="eq-note">percentile F(θ*)</span>
          </Equation>
        </MethodSection>

        <MethodSection id="method-sampling" title={t('methods.samplingTitle')}>
          <p>{t('methods.samplingBody')}</p>
          <Equation
            label={t('methods.equationLabel')}
            aria="Correlated standard normal draws Z equal the lower Cholesky factor L of the correlation matrix times independent standard normal draws epsilon. Lambda is reserved and equals zero in v1."
          >
            Z = L · ε, ε ∼ N(0, I), λ = 0
          </Equation>
        </MethodSection>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <MethodSection id="method-price" title={t('methods.priceYearTitle')}>
          <p>{t('methods.priceYearBody')}</p>
        </MethodSection>
        <MethodSection id="method-tax" title={t('methods.taxTitle')}>
          <p>{t('methods.taxBody')}</p>
        </MethodSection>
        <MethodSection id="method-lambda" title={t('methods.lambdaTitle')}>
          <p>{t('methods.lambdaBody')}</p>
        </MethodSection>
      </div>

      <section className="hairline-card p-4" aria-labelledby="method-assumptions">
        <h2 id="method-assumptions" className="text-base font-semibold text-ink">
          {t('methods.assumptionsTitle')}
        </h2>
        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {[
            [t('methods.assumptionPriceYear'), String(priceYear)],
            [t('methods.assumptionCurrency'), currency],
            [
              t('methods.assumptionSeed'),
              sim ? formatInteger(sim.seed, locale) : '—',
            ],
            [
              t('methods.assumptionSamples'),
              sim ? formatInteger(sim.default_samples, locale) : '—',
            ],
            [t('methods.assumptionFast'), sim ? formatInteger(sim.fast_samples, locale) : '—'],
            [t('methods.assumptionHigh'), sim ? formatInteger(sim.high_precision_samples, locale) : '—'],
            [t('methods.assumptionLambda'), '0'],
            [t('methods.assumptionTax'), '0'],
            [t('methods.assumptionEngine'), engine],
            [t('methods.assumptionData'), dataVersion],
          ].map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-3 border-b border-line pb-1">
              <dt className="text-muted">{label}</dt>
              <dd className="tabular-nums text-ink">{value}</dd>
            </div>
          ))}
        </dl>
        {sim ? (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-ink">{t('methods.rhoTitle')}</h3>
            <dl className="mt-2 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              {[
                [t('methods.rhoCostBuild'), sim.rho_cost_build],
                [t('methods.rhoLicensingBuild'), sim.rho_licensing_build],
                [t('methods.rhoCostLicensing'), sim.rho_cost_licensing],
              ].map(([label, value]) => (
                <div key={String(label)} className="flex items-baseline justify-between gap-3 border-b border-line pb-1">
                  <dt className="text-muted">{label}</dt>
                  <dd className="tabular-nums text-ink">
                    {formatNumber(Number(value), locale, { maximumSignificantDigits: 3 })}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </section>

      <section className="hairline-card p-4" aria-labelledby="method-symbols">
        <h2 id="method-symbols" className="text-base font-semibold text-ink">
          {t('methods.variablesTitle')}
        </h2>
        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {variableList.map(([symbol, meaning]) => (
            <div key={symbol} className="flex items-baseline gap-3 border-b border-line pb-1">
              <dt className="min-w-[42px] font-medium italic text-ink">{symbol}</dt>
              <dd className="text-muted">{meaning}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="text-xs leading-5 text-muted">{t('methods.notice')}</p>
      <p className="text-xs leading-5 text-muted">{t('methods.reservedBody')}</p>
    </div>
  );
}
