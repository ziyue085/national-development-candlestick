/**
 * Phase 16 range helpers.
 * Distinguish fullAvailableRange (union of every series, per-indicator/country
 * independent starts) from commonComparableRange (intersection across series
 * that are at least conditionally comparable). Used to enforce that the
 * comprehensive view only uses the jointly comparable window.
 */
import type { ComparabilityStatus } from "./phase16Types";

export interface SeriesRange {
  country: string;
  indicator: string;
  startYear: number;
  endYear: number;
  comparability: ComparabilityStatus;
}

export function fullAvailableRange(series: SeriesRange[]): { startYear: number; endYear: number } {
  if (series.length === 0) return { startYear: 0, endYear: 0 };
  const starts = series.map((s) => s.startYear);
  const ends = series.map((s) => s.endYear);
  return { startYear: Math.min(...starts), endYear: Math.max(...ends) };
}

export function commonComparableRange(series: SeriesRange[]): { startYear: number; endYear: number } {
  const comparable = series.filter((s) => s.comparability !== "notDirectlyComparable");
  if (comparable.length === 0) return { startYear: 0, endYear: 0 };
  const start = Math.max(...comparable.map((s) => s.startYear));
  const end = Math.min(...comparable.map((s) => s.endYear));
  return { startYear: start, endYear: end };
}
