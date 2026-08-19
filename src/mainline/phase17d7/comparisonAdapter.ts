/**
 * Phase 17D.7 — 比较视图适配器（curated-only，只读，确定性）。
 *
 * 链路：realDataset.curated → 四国 → 同一指标 → 对齐重叠年份 → ComparisonSeries。
 *
 * 原则：
 *  - 国家顺序固定（CHN → USA → JPN → IND），不按值排序；
 *  - 不标准化、不索引化、不 z-score、不复合；
 *  - 不排名、不评分、不标记"领先"/"落后"；
 *  - 缺失保 null（不插值、不前向/后向填充）；
 *  - 仅消费 curated，不经过 composite/scoring/weights。
 */

import realJson from "../../data/real/realDataset.json";
import type { MainlineMetric } from "../phase17d6/mainlineTypes";
import {
  MAINLINE_COUNTRY_NAMES_ZH,
  MAINLINE_METRIC_IDENTITY,
} from "../phase17d6/mainlineTypes";
import type { MainlineDatasetShape } from "../phase17d6/mainlineAdapter";
import type {
  ComparableMetricAudit,
  ComparisonCountry,
  ComparisonPoint,
  ComparisonSeries,
  TimeRange,
} from "./comparisonTypes";
import { COMPARISON_COUNTRIES } from "./comparisonTypes";
import { auditOneMetric } from "./comparabilityAudit";

const REAL_DATASET = realJson as unknown as MainlineDatasetShape;

/**
 * 比较视图适配器：同一指标 × 四国 × 时间范围过滤。
 * @param metricKey 只接受通过可比性门禁的指标
 * @param timeRange 时间范围（默认 audio.overlapStart..overlapEnd）
 */
export function buildComparisonSeries(
  metricKey: MainlineMetric,
  timeRange?: TimeRange,
  dataset: MainlineDatasetShape = REAL_DATASET,
): { audit: ComparableMetricAudit; series: ComparisonSeries } | { audit: ComparableMetricAudit; blocked: true; reason: string } {
  const audit = auditOneMetric(metricKey, dataset);

  if (audit.status !== "COMPARABLE_FOR_DESCRIPTIVE_VIEW") {
    return {
      audit,
      blocked: true,
      reason: `指标 ${metricKey} 可比性门禁未通过（${audit.status}），不进入比较视图。${audit.limitationNotes.join("；")}`,
    };
  }

  const sourceMeta = dataset.sources?.[metricKey];
  const tr = timeRange ?? { startYear: audit.overlapStart, endYear: audit.overlapEnd };
  const start = Math.max(tr.startYear, audit.overlapStart);
  const end = Math.min(tr.endYear, audit.overlapEnd);

  const points: ComparisonPoint[] = [];

  // 从 curated 取四国数据，按年份对齐
  const countryPts: Record<ComparisonCountry, Record<number, number | null>> = {} as any;
  for (const c of COMPARISON_COUNTRIES) {
    countryPts[c] = {};
    const pts = Object.values(dataset.curated?.[metricKey]?.[c] ?? {});
    for (const p of pts) {
      if (p.year >= start && p.year <= end) {
        countryPts[c][p.year] =
          typeof p.value === "number" && Number.isFinite(p.value) ? p.value : null;
      }
    }
  }

  for (let y = start; y <= end; y++) {
    const row: ComparisonPoint = { year: y };
    for (const c of COMPARISON_COUNTRIES) {
      row[c] = countryPts[c][y] ?? null;
    }
    points.push(row);
  }

  const series: ComparisonSeries = {
    metricKey,
    metricName: sourceMeta?.displayNameZh ?? metricKey,
    metricNameEn: sourceMeta?.displayNameEn ?? metricKey,
    seriesCode: audit.seriesCode,
    unit: audit.unit,
    source: audit.source,
    sourceName: sourceMeta?.sourceName ?? audit.source,
    vintage: audit.vintage,
    license: sourceMeta?.license ?? "UNKNOWN",
    overlapStart: start,
    overlapEnd: end,
    points,
  };

  return { audit, series };
}

/** 比较视图 aria 摘要（单指标，四国，描述性，不排名） */
export function buildComparisonAriaSummary(series: ComparisonSeries): string {
  const codes = COMPARISON_COUNTRIES as readonly string[];
  const parts = codes.map((c) => {
    const n = series.points.filter((p) => p[c] !== null).length;
    const first = series.points.find((p) => p[c] !== null);
    const last = [...series.points].reverse().find((p) => p[c] !== null);
    return `${MAINLINE_COUNTRY_NAMES_ZH[c as ComparisonCountry] ?? c}：${n} 个观测，${first ? `${first.year}年约 ${(first[c] as number).toFixed(1)}` : "无数据"}${last ? ` 至 ${last.year}年约 ${(last[c] as number).toFixed(1)}` : ""}`;
  });
  return (
    `跨国描述比较（实验）：${series.metricName}（${series.unit}），` +
    `${series.overlapStart}–${series.overlapEnd} 年，` +
    `来源 ${series.sourceName}（${series.seriesCode}，vintage ${series.vintage}）。` +
    `固定国家顺序（${codes.map((c) => MAINLINE_COUNTRY_NAMES_ZH[c as ComparisonCountry] ?? c).join("、")}），` +
    `仅描述性查看，不构成排名、不产生评分、不含因果结论。` +
    `${parts.join("。")}。`
  );
}
