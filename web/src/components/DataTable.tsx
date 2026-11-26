import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export type TableColumn = {
  key: string;
  label: string;
  align?: 'left' | 'right';
  width?: string;
};

export type TableRow = Record<string, ReactNode | string | number | null | undefined>;

export type TableSpec = {
  caption: string;
  columns: TableColumn[];
  rows: TableRow[];
  emptyLabel?: string;
};

type Props = {
  table: TableSpec;
  maxHeight?: number;
  className?: string;
  minWidth?: number;
};

export function DataTable({ table, maxHeight = 380, className = '', minWidth }: Props) {
  const { t } = useTranslation();
  const regionLabel = t('a11y.tableRegion', { caption: table.caption });
  return (
    <div
      className={`scroll-x rounded border border-line bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] ${className}`}
      style={{ maxHeight, overflow: 'auto' }}
      role="region"
      aria-label={regionLabel}
      tabIndex={0}
    >
      <table className="table-base" style={minWidth ? { minWidth } : undefined}>
        <caption className="sr-only">{table.caption}</caption>
        <thead>
          <tr>
            {table.columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={column.align === 'right' ? 'num-cell' : ''}
                style={column.width ? { width: column.width } : undefined}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.length === 0 ? (
            <tr>
              <td colSpan={table.columns.length} className="text-muted">
                {table.emptyLabel ?? t('charts.noData')}
              </td>
            </tr>
          ) : (
            table.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {table.columns.map((column) => (
                  <td
                    key={column.key}
                    className={column.align === 'right' ? 'num-cell' : ''}
                  >
                    {row[column.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
