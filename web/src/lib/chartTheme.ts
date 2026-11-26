import type { Theme } from '../stores/useCaseStore';

export const FONT_FAMILY =
  "'Inter Variable', Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";

/** Okabe–Ito categorical order, fixed as required. Never cycle past slot 7. */
export const SERIES_COLORS = [
  '#0072B2',
  '#D55E00',
  '#009E73',
  '#E69F00',
  '#CC79A7',
  '#56B4E9',
  '#F0E442',
] as const;

export const TAG_COLORS = {
  M: '#0072B2',
  R: '#009E73',
  A: '#D55E00',
} as const;

/** Viridis stops, used only for sequential LCOE heatmaps as specified. */
export const VIRIDIS = ['#440154', '#414487', '#2A788E', '#22A884', '#7AD151', '#FDE725'];

export type ChartTheme = {
  theme: Theme;
  surface: string;
  ink: string;
  muted: string;
  grid: string;
  axis: string;
  neutralZero: string;
  positive: string;
  negative: string;
  warning: string;
  accent: string;
  accentStrong: string;
  tooltipBg: string;
  tooltipBorder: string;
  font: string;
};

export function chartTheme(theme: Theme): ChartTheme {
  const dark = theme === 'dark';
  return {
    theme,
    surface: dark ? '#111a2b' : '#ffffff',
    ink: dark ? '#e9eff8' : '#141a24',
    muted: dark ? '#a2b0c4' : '#576375',
    grid: dark ? '#26344b' : '#e5e9f0',
    axis: dark ? '#465772' : '#c3cbd7',
    neutralZero: dark ? '#383838' : '#efefef',
    positive: dark ? '#66dcb5' : '#00684c',
    negative: dark ? '#ff9c92' : '#b3261e',
    warning: dark ? '#f2b34b' : '#9a5c00',
    accent: dark ? '#8ab8ff' : '#1557b0',
    accentStrong: dark ? '#2b67cb' : '#0d4696',
    tooltipBg: dark ? '#162137' : '#ffffff',
    tooltipBorder: dark ? '#3c4e6b' : '#bcc6d4',
    font: FONT_FAMILY,
  };
}

export function tooltipBase(t: ChartTheme) {
  return {
    backgroundColor: t.tooltipBg,
    borderColor: t.tooltipBorder,
    borderWidth: 1,
    padding: [8, 10],
    textStyle: {
      color: t.ink,
      fontFamily: t.font,
      fontSize: 12,
    },
    extraCssText: 'border-radius:6px;box-shadow:none;',
  };
}

export function axisLabelStyle(t: ChartTheme) {
  return {
    color: t.muted,
    fontFamily: t.font,
    fontSize: 12,
  };
}

export function secondaryAxisLabelStyle(t: ChartTheme) {
  return {
    color: t.muted,
    fontFamily: t.font,
    fontSize: 12,
  };
}

export function splitLineStyle(t: ChartTheme) {
  return {
    show: true,
    lineStyle: {
      color: t.grid,
      width: 1,
      type: 'solid' as const,
    },
  };
}

export function axisLineStyle(t: ChartTheme) {
  return {
    show: true,
    lineStyle: {
      color: t.axis,
      width: 1,
      type: 'solid' as const,
    },
  };
}

export function legendStyle(t: ChartTheme) {
  return {
    textStyle: {
      color: t.ink,
      fontFamily: t.font,
      fontSize: 12,
    },
    itemWidth: 12,
    itemHeight: 8,
    icon: 'roundRect',
    inactiveColor: t.muted,
    pageTextStyle: { color: t.muted },
  };
}

export function divergingNpvColors(t: ChartTheme): string[] {
  // Symmetric around the neutral grey midpoint. The visualMap is made
  // symmetric around zero so the middle stop is exactly NPV = 0.
  return t.theme === 'dark'
    ? ['#257de0', '#4f9ae8', '#94c2ef', '#383838', '#d98a8a', '#dc3c3d', '#a82a2b']
    : ['#1757ac', '#519ced', '#b6d5f8', '#efefef', '#f2b6b3', '#dc3c3d', '#9e2425'];
}

export function neutralLineStyle(t: ChartTheme) {
  return {
    lineStyle: {
      color: t.muted,
      width: 1,
      type: 'dashed' as const,
    },
    label: {
      color: t.muted,
      fontSize: 11,
      fontFamily: t.font,
    },
  };
}
