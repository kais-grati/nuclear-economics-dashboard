import { useEffect, useRef, type MutableRefObject } from 'react';
import type { EChartsOption } from 'echarts';
import { echarts, type EChartsInstance } from '../lib/echarts';

type Props = {
  option: EChartsOption;
  height: number;
  ariaLabel: string;
  chartRef?: MutableRefObject<EChartsInstance | null>;
  className?: string;
};

export function EChart({ option, height, ariaLabel, chartRef, className = '' }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<EChartsInstance | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const chart = echarts.init(host, undefined, { renderer: 'svg' });
    instanceRef.current = chart;
    if (chartRef) chartRef.current = chart;
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            chart.resize();
          })
        : null;
    observer?.observe(host);
    return () => {
      observer?.disconnect();
      chart.dispose();
      instanceRef.current = null;
      if (chartRef) chartRef.current = null;
    };
  }, [chartRef]);

  useEffect(() => {
    const chart = instanceRef.current;
    if (!chart) return;
    chart.setOption(option, { notMerge: true, lazyUpdate: false });
  }, [option]);

  useEffect(() => {
    const chart = instanceRef.current;
    if (!chart) return;
    const id = window.setTimeout(() => chart.resize(), 60);
    return () => window.clearTimeout(id);
  }, [height]);

  return (
    <div
      ref={hostRef}
      role="img"
      aria-label={ariaLabel}
      className={`chart-host w-full ${className}`}
      style={{ height }}
    />
  );
}
