import { useTranslation } from 'react-i18next';
import { useCaseStore } from '../stores/useCaseStore';
import { DistributionChart } from '../components/charts/DistributionChart';
import {
  AnnualCashflowChart,
  CumulativeCashChart,
  PhaseStrip,
} from '../components/charts/CashflowCharts';

export function OverviewView() {
  const { t } = useTranslation();
  const result = useCaseStore((state) => state.result);
  if (!result) return null;
  return (
    <div
      role="tabpanel"
      id="panel-overview"
      aria-labelledby="tab-overview"
      tabIndex={0}
      className="space-y-4 focus-visible:outline-none"
    >
      <p className="max-w-[900px] text-sm leading-5 text-muted">{t('overview.intro')}</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <DistributionChart
          id="chart-lcoe"
          payload={result.distributions.lcoe}
          kpi={result.kpis.lcoe}
          title={t('overview.lcoeChart')}
        />
        <DistributionChart
          id="chart-npv"
          payload={result.distributions.npv}
          kpi={result.kpis.npv}
          title={t('overview.npvChart')}
        />
      </div>
      <PhaseStrip payload={result.cashflow} />
      <AnnualCashflowChart payload={result.cashflow} id="chart-annual-cashflow" />
      <CumulativeCashChart payload={result.cashflow} id="chart-cumulative-cash" />
    </div>
  );
}
