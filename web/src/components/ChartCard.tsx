import { useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { EChartsInstance } from '../lib/echarts';
import { exportChartImage, downloadCsv, csvFilenameForChart } from '../lib/export';
import { useCaseStore } from '../stores/useCaseStore';
import { chartTheme } from '../lib/chartTheme';
import { DataTable, type TableSpec } from './DataTable';
import { MenuButton } from './Menu';
import { Icon } from './Icon';

type Props = {
  title: string;
  subtitle?: string;
  unit?: string | null;
  children: ReactNode;
  chartRef?: RefObject<EChartsInstance | null>;
  table?: TableSpec | null;
  csv?: string | null;
  exportBase?: string;
  actions?: ReactNode;
  headingLevel?: 'h2' | 'h3';
  className?: string;
  id?: string;
};

export function ChartCard({
  title,
  subtitle,
  unit,
  children,
  chartRef,
  table,
  csv,
  exportBase,
  actions,
  headingLevel = 'h3',
  className = '',
  id,
}: Props) {
  const { t } = useTranslation();
  const theme = useCaseStore((state) => state.theme);
  const pushNotice = useCaseStore((state) => state.pushNotice);
  const [tableOpen, setTableOpen] = useState(false);
  const Heading = headingLevel;
  const colors = chartTheme(theme);

  const disclaimer = t('banner.text');

  const exportImage = async (format: 'png' | 'svg') => {
    const chart = chartRef?.current;
    if (!chart) {
      pushNotice('error', 'exportMenu.chartExportError');
      return;
    }
    try {
      await exportChartImage(chart, format, {
        title,
        subtitle: subtitle ?? unit ?? '',
        disclaimer,
        background: colors.surface,
        ink: colors.ink,
        muted: colors.muted,
        filenameBase: exportBase ?? title,
      });
    } catch {
      pushNotice('error', 'exportMenu.chartExportError');
    }
  };

  const exportCsv = () => {
    if (!csv) return;
    downloadCsv(csvFilenameForChart(title), csv, disclaimer);
  };

  return (
    <section
      id={id}
      className={`hairline-card flex min-w-0 flex-col ${className}`}
      aria-labelledby={id ? `${id}-title` : undefined}
    >
      <header className="flex flex-wrap items-start justify-between gap-3 px-4 pb-3 pt-3">
        <div className="min-w-0">
          <Heading
            id={id ? `${id}-title` : undefined}
            className="text-base font-semibold leading-6 text-ink"
          >
            {title}
          </Heading>
          {subtitle ? <p className="mt-0.5 text-xs text-muted">{subtitle}</p> : null}
          {unit ? (
            <p className="mt-1 inline-flex items-center gap-1 rounded bg-surface-2 px-1.5 py-0.5 text-xs text-ink-2">
              <Icon name="layers" size={11} />
              {t('charts.unit', { unit })}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          {actions}
          {table ? (
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded border border-line-strong bg-surface px-2 py-1.5 text-xs text-ink-2 hover:bg-surface-2 hover:text-ink"
              aria-expanded={tableOpen}
              aria-controls={id ? `${id}-table` : undefined}
              onClick={() => setTableOpen((value) => !value)}
            >
              <Icon name="table" size={14} />
              {t('charts.table')}
            </button>
          ) : null}
          <MenuButton
            variant="icon"
            label={t('charts.export')}
            ariaLabel={t('charts.exportChart', { title })}
            icon="download"
            items={[
              {
                key: 'png',
                label: t('charts.png'),
                icon: 'download',
                onSelect: () => void exportImage('png'),
              },
              {
                key: 'svg',
                label: t('charts.svg'),
                icon: 'download',
                onSelect: () => void exportImage('svg'),
              },
              {
                key: 'csv',
                label: t('charts.csv'),
                icon: 'file-json',
                disabled: !csv,
                onSelect: exportCsv,
              },
            ]}
          />
        </div>
      </header>
      <div className="min-w-0 flex-1 px-3 pb-3">{children}</div>
      {table && tableOpen ? (
        <div className="border-t border-line px-4 py-3" id={id ? `${id}-table` : undefined}>
          <DataTable table={table} />
        </div>
      ) : null}
    </section>
  );
}
