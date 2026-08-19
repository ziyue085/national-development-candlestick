import type { ConfidenceLevel } from "../models/candle";
import { CONFIDENCE_META } from "../config";

export function formatScore(x: number | null | undefined): string {
  if (x == null || Number.isNaN(x)) return "—";
  return x.toFixed(1);
}

export function formatPct(x: number | null | undefined, decimals = 1): string {
  if (x == null || Number.isNaN(x)) return "—";
  return `${(x * 100).toFixed(decimals)}%`;
}

export function formatSigned(x: number | null | undefined, decimals = 1): string {
  if (x == null || Number.isNaN(x)) return "—";
  const v = x.toFixed(decimals);
  return x >= 0 ? `+${v}` : v;
}

export function confidenceLabel(c: ConfidenceLevel): string {
  return CONFIDENCE_META[c]?.label ?? c;
}

export function formatYearRange(start: number, end: number): string {
  return `${start}–${end}`;
}

/** 千分位 */
export function formatNumber(x: number): string {
  return x.toLocaleString("en-US");
}
