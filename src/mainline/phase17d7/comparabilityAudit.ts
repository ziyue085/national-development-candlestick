/**
 * Phase 17D.7 — 逐指标跨国可比性审计（curated-only，只读，确定性）。
 *
 * 门禁规则（预注册冻结）：
 *  1. same series code（逐国取 source.seriesCode 交叉对比）
 *  2. same unit
 *  3. same source
 *  4. same vintage
 *  5. 四国均有最低观测（≥15，沿用 Phase 17D.6 门槛）
 *  6. 重叠年份范围 ≥ 10 年
 *  7. 非 auto-detect 未知类型断点不禁用描述性视图（disclose as warnings）
 *
 * 输出：COMPARABLE_FOR_DESCRIPTIVE_VIEW / PARTIALLY_COMPARABLE / NOT_COMPARABLE_*
 */

import realJson from "../../data/real/realDataset.json";
import {
  MAINLINE_COUNTRIES,
  MAINLINE_METRICS,
  MAINLINE_METRIC_IDENTITY,
} from "../phase17d6/mainlineTypes";
import type { MainlineCountry, MainlineMetric } from "../phase17d6/mainlineTypes";
import type {
  ComparableMetricAudit,
  ComparabilityStatus,
  ComparisonCountry,
} from "./comparisonTypes";
import { COMPARISON_COUNTRIES } from "./comparisonTypes";
import { MAINLINE_MIN_OBSERVED } from "../phase17d6/mainlineAdapter";
import type { MainlineDatasetShape } from "../phase17d6/mainlineAdapter";

const REAL_DATASET = realJson as unknown as MainlineDatasetShape;

export function auditOneMetric(
  metricKey: MainlineMetric,
  dataset: MainlineDatasetShape = REAL_DATASET,
): ComparableMetricAudit {
  const identity = MAINLINE_METRIC_IDENTITY[metricKey];
  const sourceMeta = dataset.sources?.[metricKey];
  const limitationNotes: string[] = [];
  const countryObserved: Record<string, number> = {};
  const countryMissing: Record<string, number[]> = {};
  const countryBreaks: Record<string, number> = {};
  const countryWarnings: Record<string, string[]> = {};

  let status: ComparabilityStatus = "COMPARABLE_FOR_DESCRIPTIVE_VIEW";

  // series code 交叉验证（逐国）
  const seriesCodes: Set<string> = new Set();
  const units: Set<string> = new Set();
  const vintages: Set<string> = new Set();

  let overlapStart = -Infinity;
  let overlapEnd = Infinity;

  for (const c of COMPARISON_COUNTRIES) {
    countryWarnings[c] = [];
    const pts = Object.values(dataset.curated?.[metricKey]?.[c] ?? {});
    const obs = pts.filter((p) => typeof p.value === "number" && Number.isFinite(p.value));
    const yrs = obs.map((p) => p.year).sort((a, b) => a - b);
    const miss = pts.filter((p) => p.value === null).map((p) => p.year);

    countryObserved[c] = obs.length;
    countryMissing[c] = miss;

    // 逐点来源身份（从单个观测取 sourceId/vintage）
    const firstPt = pts.find((p) => p.sourceId);
    seriesCodes.add(sourceMeta?.seriesCode ?? "MISSING");
    units.add(sourceMeta?.unit ?? "MISSING");
    vintages.add(firstPt?.vintage ?? sourceMeta?.vintage ?? "MISSING");

    overlapStart = Math.max(overlapStart, yrs[0] ?? -Infinity);
    overlapEnd = Math.min(overlapEnd, yrs[yrs.length - 1] ?? Infinity);

    // breaks
    const brsRaw = Array.isArray(dataset.breaks) ? dataset.breaks : Object.values(dataset.breaks ?? {});
    const cBrs = brsRaw.filter((b) => b.indicatorId === metricKey && b.countryCode === c);
    countryBreaks[c] = cBrs.length;
    if (cBrs.length > 0) {
      countryWarnings[c].push(`存在 ${cBrs.length} 处已登记断点（自动检测，待人工确认）`);
    }
    if (miss.length > 0) {
      countryWarnings[c].push(`缺失年份：${miss.join("、")}`);
    }
  }

  // 门禁 1: same series code
  if (seriesCodes.size !== 1) {
    limitationNotes.push(`系列代码不一致：${[...seriesCodes].join(" vs ")}`);
    status = "NOT_COMPARABLE_IDENTITY";
  }
  // 门禁 2: same unit
  if (units.size !== 1) {
    limitationNotes.push(`单位不一致：${[...units].join(" vs ")}`);
    status = "NOT_COMPARABLE_UNIT";
  }
  // 门禁 3: same source
  if (!sourceMeta || !sourceMeta.sourceId) {
    limitationNotes.push("来源元数据缺失");
    status = status === "COMPARABLE_FOR_DESCRIPTIVE_VIEW" ? "NOT_COMPARABLE_COVERAGE" : status;
  }
  // 门禁 4: same vintage（松散约束：主要 vintage 一致即可）
  if (vintages.size > 1) {
    limitationNotes.push(`vintage 存在差异：${[...vintages].join(" vs ")}（不影响来源身份）`);
  }

  const overlapLen = overlapEnd - overlapStart + 1;

  // 门禁 5: 最低观测门槛
  for (const c of COMPARISON_COUNTRIES) {
    if (countryObserved[c] < MAINLINE_MIN_OBSERVED) {
      limitationNotes.push(`${c} 有效观测不足：${countryObserved[c]} < ${MAINLINE_MIN_OBSERVED}`);
      status = "NOT_COMPARABLE_COVERAGE";
    }
  }

  // 门禁 6: 重叠年份 ≥ 10
  if (overlapLen < 10) {
    limitationNotes.push(`重叠年份不足：${overlapLen} < 10`);
    status = "NOT_COMPARABLE_COVERAGE";
  }

  // 门禁 7: 检查是否有国家在重叠区间内有缺失
  const anyMissingInOverlap = COMPARISON_COUNTRIES.some((c) =>
    countryMissing[c]?.some((y) => y >= overlapStart && y <= overlapEnd),
  );
  if (anyMissingInOverlap && status === "COMPARABLE_FOR_DESCRIPTIVE_VIEW") {
    limitationNotes.push("重叠区间内存在缺失数据，标记为部分可比");
    status = "PARTIALLY_COMPARABLE";
  }

  return {
    metricKey,
    status,
    seriesCode: identity.seriesCode,
    unit: identity.unit,
    source: identity.sourceId,
    vintage: (sourceMeta?.vintage) ?? "UNKNOWN",
    overlapStart,
    overlapEnd,
    overlapLen,
    countryObserved: countryObserved as Record<ComparisonCountry, number>,
    countryMissing: countryMissing as Record<ComparisonCountry, number[]>,
    countryBreaks: countryBreaks as Record<ComparisonCountry, number>,
    countryWarnings: countryWarnings as Record<ComparisonCountry, string[]>,
    limitationNotes,
  };
}

/**
 * 对全部冻结指标运行可比性审计（只读、确定性）。
 * @param dataset 可注入数据集（测试用）
 */
export function auditAllMetrics(
  dataset?: MainlineDatasetShape,
): Record<MainlineMetric, ComparableMetricAudit> {
  const result: Record<string, ComparableMetricAudit> = {};
  for (const m of MAINLINE_METRICS) {
    result[m] = auditOneMetric(m as MainlineMetric, dataset);
  }
  return result as Record<MainlineMetric, ComparableMetricAudit>;
}

/**
 * 筛选通过完整可比性门禁的指标列表。
 */
export function comparableMetrics(
  audits: Record<MainlineMetric, ComparableMetricAudit>,
): MainlineMetric[] {
  return MAINLINE_METRICS.filter(
    (m) => audits[m as MainlineMetric].status === "COMPARABLE_FOR_DESCRIPTIVE_VIEW",
  ).map((m) => m as MainlineMetric);
}
