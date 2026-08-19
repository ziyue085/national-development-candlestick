import type { ScoreDB } from "./scoringService";
import { getYearScore } from "./scoringService";
import type { SelectedMetric } from "../models/analysis";

export interface ComparisonSeries {
  years: number[];
  a: (number | null)[];
  b: (number | null)[];
}

/** 两个国家在某指标上的逐年对比序列（用于对比面板与叠加） */
export function getComparisonSeries(
  db: ScoreDB,
  codeA: string,
  codeB: string,
  startYear: number,
  endYear: number,
  metric: SelectedMetric
): ComparisonSeries {
  const years: number[] = [];
  const a: (number | null)[] = [];
  const b: (number | null)[] = [];
  for (let y = startYear; y <= endYear; y++) {
    years.push(y);
    const sa = getYearScore(db, codeA, y);
    const sb = getYearScore(db, codeB, y);
    if (metric === "composite") {
      a.push(sa && sa.coverage > 0 ? sa.total : null);
      b.push(sb && sb.coverage > 0 ? sb.total : null);
    } else {
      a.push(sa && sa.coverage > 0 ? sa.dims[metric] ?? null : null);
      b.push(sb && sb.coverage > 0 ? sb.dims[metric] ?? null : null);
    }
  }
  return { years, a, b };
}

/** 两个国家在末年的维度分对比，用于雷达式对比 */
export function getDimensionComparison(
  db: ScoreDB,
  codeA: string,
  codeB: string,
  year: number
): Record<string, { a: number | null; b: number | null }> {
  const sa = getYearScore(db, codeA, year);
  const sb = getYearScore(db, codeB, year);
  const out: Record<string, { a: number | null; b: number | null }> = {};
  if (sa && sb) {
    for (const dim of Object.keys(sa.dims)) {
      out[dim] = { a: sa.dims[dim] ?? null, b: sb.dims[dim] ?? null };
    }
  }
  return out;
}
