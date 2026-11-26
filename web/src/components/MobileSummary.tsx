import { useTranslation } from 'react-i18next';
import { useCaseStore } from '../stores/useCaseStore';
import { KpiStrip } from './KpiStrip';
import { DistributionChart } from './charts/DistributionChart';
import { CumulativeCashChart } from './charts/CashflowCharts';
import { Icon } from './Icon';

export function MobileSummary() {
  const { t } = useTranslation();
  const result = useCaseStore((state) => state.result);
  if (!result) return null;
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 rounded-md border border-accent bg-accent-soft p-3 text-accent">
        <Icon name="info-square" size={15} className="mt-[1px] shrink-0" />
        <p className="text-xs leading-4">{t('app.mobileNotice')}</p>
      </div>
      <h2 className="text-base font-semibold text-ink">{t('app.mobileSummary')}</h2>
      <KpiStrip />
      <DistributionChart
        payload={result.distributions.lcoe}
        kpi={result.kpis.lcoe}
        title={t('overview.lcoeChart')}
        height={280}
      />
      <DistributionChart
        payload={result.distributions.npv}
        kpi={result.kpis.npv}
        title={t('overview.npvChart')}
        height={260}
      />
      <CumulativeCashChart payload={result.cashflow} />
    </div>
  );
}
