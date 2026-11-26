import { isFiniteNumber } from './format';

/**
 * Converts a share that may be returned as a fraction (0.82) or in percentage
 * points (82) to percentage points. Used only for display geometry; the value
 * rendered as text keeps the API's own numeric value via formatPercentAuto.
 */
export function asFractionPercent(value: number | null | undefined): number | null {
  if (!isFiniteNumber(value)) return null;
  return Math.abs(value) <= 1.5 ? value * 100 : value;
}
