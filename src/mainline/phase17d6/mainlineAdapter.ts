/**
 * Phase 17D.6 — 统一分层只读 typed adapter。
 *
 * 数据链路：realDataset.curated → country → layer → metric → typed native series。
 *
 * 原则（预注册冻结）：
 *  - 只读、确定性；不修改 realDataset；不下载；不标准化；不加权；不插值；
 *    不平滑；不差分；不计算排名；不计算 composite；
 *  - 缺失保 null/gap；原值保留；负值保留；0 保留；
 *  - 身份门禁失败 → BLOCKED_IDENTITY；覆盖不足 → BLOCKED_COVERAGE；
 *    层/组合越权 → BLOCKED_UNSUPPORTED_*；一律不静默 fallback 到 CHN/mock/composite；
 *  - 禁止消费 scoreDBByMode / realScoring / DEFAULT_WEIGHTS / composite /
 *    candleService / CandlestickChart / Bridge1。
 */

import realJson from "../../data/real/realDataset.json";

import type {
  MainlineBreak,
  MainlineCountry,
  MainlineLayer,
  MainlineMetric,
  MainlinePoint,
  MainlineResult,
  MainlineSeries,
} from "./mainlineTypes";
import {
  LAYER_METRICS,
  MAINLINE_COUNTRIES,
  MAINLINE_COUNTRY_NAMES_ZH,
  MAINLINE_L1_LABELS,
  MAINLINE_L2_LABELS,
  MAINLINE_LAYERS,
  MAINLINE_MANDATORY_LABELS,
  MAINLINE_METRIC_IDENTITY,
  MAINLINE_METRICS,
  METRIC_DIRECTIONALITY,
  METRIC_TO_LAYER,
} from "./mainlineTypes";

// ── curated 数据形状（仅声明本 adapter 读取的字段）─────────────────────
interface CuratedPointShape {
  indicatorId: string;
  countryCode: string;
  year: number;
  value: number | null;
  status: string;
  sourceId: string;
  vintage: string;
}

interface SourceMetaShape {
  indicatorId: string;
  displayNameZh: string;
  displayNameEn: string;
  unit: string;
  sourceId: string;
  sourceName: string;
  seriesCode: string;
  vintage: string;
  license: string;
}

interface BreakShape {
  indicatorId: string;
  countryCode: string;
  year: number;
  type: string;
  description: string;
}

export interface MainlineDatasetShape {
  datasetMode: string;
  vintage: string;
  curated: Record<string, Record<string, Record<string, CuratedPointShape>>>;
  sources: Record<string, SourceMetaShape>;
  breaks?: Record<string, BreakShape> | BreakShape[];
}

const REAL_DATASET = realJson as unknown as MainlineDatasetShape;

/** 契约门槛：每个 country × metric 至少 15 个有效观测 */
export const MAINLINE_MIN_OBSERVED = 15;

/**
 * 构造某国某层某指标的 typed native series（确定性、只读）。
 * @param country 四国之一
 * @param layer 冻结 Layer 之一
 * @param metricKey 冻结指标之一
 * @param dataset 可注入数据集（测试用）；默认 realDataset.json
 */
export function buildMainlineSeries(
  country: MainlineCountry,
  layer: MainlineLayer,
  metricKey: MainlineMetric,
  dataset: MainlineDatasetShape = REAL_DATASET,
): MainlineResult {
  // 1. 运行时域防御（防止字符串越权传入）
  if (!(MAINLINE_COUNTRIES as readonly string[]).includes(country)) {
    return {
      status: "BLOCKED_UNSUPPORTED_COUNTRY_METRIC",
      country: String(country),
      layer: String(layer),
      metricKey: String(metricKey),
      reasons: [`国家超出冻结域：${String(country)}`],
    };
  }
  if (!(MAINLINE_LAYERS as readonly string[]).includes(layer)) {
    return {
      status: "BLOCKED_UNSUPPORTED_LAYER",
      country,
      layer: String(layer),
      metricKey: String(metricKey),
      reasons: [`Layer 超出冻结域：${String(layer)}（Layer 3 兑现层为 Research Lab only）`],
    };
  }
  if (!(MAINLINE_METRICS as readonly string[]).includes(metricKey)) {
    return {
      status: "BLOCKED_UNSUPPORTED_COUNTRY_METRIC",
      country,
      layer,
      metricKey: String(metricKey),
      reasons: [`指标超出冻结域：${String(metricKey)}`],
    };
  }
  // 2. layer × metric 一致性（切层后不得保留另一层指标）
  if (METRIC_TO_LAYER[metricKey] !== layer || !LAYER_METRICS[layer].includes(metricKey)) {
    return {
      status: "BLOCKED_UNSUPPORTED_LAYER",
      country,
      layer,
      metricKey,
      reasons: [`指标 ${metricKey} 不属于 ${layer}，拒绝跨层渲染（不静默切换）`],
    };
  }

  const identityReasons: string[] = [];

  // 3. 数据集身份
  if (dataset.datasetMode !== "realPilot") {
    identityReasons.push(`datasetMode 身份失败：期望 realPilot，实际 ${String(dataset.datasetMode)}`);
  }
  if (!dataset.curated || typeof dataset.curated !== "object") {
    identityReasons.push("curated 字段缺失：拒绝从任何其他字段取数");
  }

  // 4. 指标来源身份（冻结契约逐项核验）
  const identity = MAINLINE_METRIC_IDENTITY[metricKey];
  const sourceMeta = dataset.sources?.[metricKey];
  if (!sourceMeta) {
    identityReasons.push(`sources.${metricKey} 缺失：无法验证数据来源身份`);
  } else {
    if (sourceMeta.sourceId !== identity.sourceId) {
      identityReasons.push(`来源身份失败：期望 ${identity.sourceId}，实际 ${sourceMeta.sourceId}`);
    }
    if (sourceMeta.seriesCode !== identity.seriesCode) {
      identityReasons.push(
        `series code 身份失败：期望 ${identity.seriesCode}，实际 ${sourceMeta.seriesCode}`,
      );
    }
    if (sourceMeta.unit !== identity.unit) {
      identityReasons.push(`单位身份失败：期望 ${identity.unit}，实际 ${sourceMeta.unit}`);
    }
    if (!sourceMeta.vintage) identityReasons.push("来源 vintage 缺失");
    if (!sourceMeta.license) identityReasons.push("来源 license 缺失");
  }

  const byCountry = dataset.curated?.[metricKey]?.[country];
  if (!byCountry || Object.keys(byCountry).length === 0) {
    identityReasons.push(`curated.${metricKey}.${country} 无观测数据`);
  }

  if (identityReasons.length > 0 || !byCountry || !sourceMeta) {
    return { status: "BLOCKED_IDENTITY", country, layer, metricKey, reasons: identityReasons };
  }

  // 5. 逐点身份核验 + 组装（原值直通；缺失保 gap；负值/0 保留）
  const points: MainlinePoint[] = [];
  const seenYears = new Set<number>();
  const duplicateYears: number[] = [];

  for (const p of Object.values(byCountry)) {
    if (p.indicatorId !== metricKey) {
      identityReasons.push(`观测点指标身份失败：year=${p.year} indicatorId=${p.indicatorId}`);
      continue;
    }
    if (p.countryCode !== country) {
      identityReasons.push(`观测点国家身份失败：year=${p.year} countryCode=${p.countryCode}`);
      continue;
    }
    if (!Number.isInteger(p.year)) {
      identityReasons.push(`观测点年份非法：${String(p.year)}`);
      continue;
    }
    if (seenYears.has(p.year)) {
      duplicateYears.push(p.year);
      identityReasons.push(`重复年份：${p.year}`);
      continue;
    }
    seenYears.add(p.year);
    points.push({
      year: p.year,
      value: typeof p.value === "number" && Number.isFinite(p.value) ? p.value : null,
      status: p.status,
      sourceId: p.sourceId,
      vintage: p.vintage,
    });
  }

  if (identityReasons.length > 0) {
    return { status: "BLOCKED_IDENTITY", country, layer, metricKey, reasons: identityReasons };
  }

  // 6. 年份升序（确定性排序，非按值排序）
  points.sort((a, b) => a.year - b.year);

  const observed = points.filter((p) => p.value !== null);
  const missingYears = points.filter((p) => p.value === null).map((p) => p.year);
  const negativeYears = points
    .filter((p) => p.value !== null && (p.value as number) < 0)
    .map((p) => p.year);
  const zeroYears = points.filter((p) => p.value === 0).map((p) => p.year);

  // 7. 最低观测门槛（覆盖门禁）
  if (observed.length < MAINLINE_MIN_OBSERVED) {
    return {
      status: "BLOCKED_COVERAGE",
      country,
      layer,
      metricKey,
      reasons: [
        `有效观测不足：observed=${observed.length} < ${MAINLINE_MIN_OBSERVED}（契约门槛，不回退）`,
      ],
    };
  }

  // 8. 已知断点转述（只读，不隐藏，不平滑）
  const breaksRaw: BreakShape[] = Array.isArray(dataset.breaks)
    ? dataset.breaks
    : Object.values(dataset.breaks ?? {});
  const breaks: MainlineBreak[] = breaksRaw
    .filter((b) => b.indicatorId === metricKey && b.countryCode === country)
    .map((b) => ({ year: b.year, type: b.type, description: b.description }));

  const extraLabels = layer === "L2_DEVELOPMENT_MOMENTUM" ? MAINLINE_L2_LABELS : MAINLINE_L1_LABELS;

  const warnings: string[] = [];
  if (missingYears.length > 0) {
    warnings.push(`存在缺失年份（保持 gap，不插值）：${missingYears.join("、")}`);
  }
  if (breaks.length > 0) {
    warnings.push(`存在已登记数据断点 ${breaks.length} 处（如实转述，不平滑）`);
  }

  const series: MainlineSeries = {
    countryCode: country,
    countryName: MAINLINE_COUNTRY_NAMES_ZH[country],
    layer,
    metricKey,
    metricName: sourceMeta.displayNameZh,
    metricNameEn: sourceMeta.displayNameEn,
    seriesCode: sourceMeta.seriesCode,
    unit: sourceMeta.unit,
    source: sourceMeta.sourceId,
    sourceName: sourceMeta.sourceName,
    vintage: sourceMeta.vintage,
    license: sourceMeta.license,
    startYear: points[0].year,
    endYear: points[points.length - 1].year,
    observedCount: observed.length,
    missingYears,
    duplicateYears,
    breaks,
    points,
    negativeYears,
    zeroYears,
    directionality: METRIC_DIRECTIONALITY[metricKey],
    mandatoryLabels: [...MAINLINE_MANDATORY_LABELS, ...extraLabels],
    warnings,
  };

  return { status: "READY", series };
}

/** 屏幕阅读器摘要（纯函数）。明确"单国查看、不构成排名、无优劣判断"。 */
export function buildMainlineAriaSummary(series: MainlineSeries): string {
  const first = series.points.find((p) => p.value !== null);
  const last = [...series.points].reverse().find((p) => p.value !== null);
  const missingText =
    series.missingYears.length === 0
      ? "无缺失年份"
      : `缺失年份：${series.missingYears.join("、")}（保持空缺，不插值）`;
  const layerText =
    series.layer === "L2_DEVELOPMENT_MOMENTUM"
      ? "Layer 2 发展动能（官方年度变化率，零轴表达）"
      : "Layer 1 发展水平（状态趋势）";
  return (
    `当前查看国家：${series.countryName}。${series.metricName}（${series.unit}），` +
    `${series.startYear}至${series.endYear}年，共 ${series.observedCount} 个有效观测，${missingText}。` +
    `${first ? `${first.year}年约 ${(first.value ?? 0).toFixed(1)}，` : ""}` +
    `${last ? `${last.year}年约 ${(last.value ?? 0).toFixed(1)}。` : ""}` +
    `数据来源 ${series.sourceName}（${series.seriesCode}，vintage ${series.vintage}）。` +
    `本视图为${layerText}真实数据主线 Pilot，单国单指标查看，不构成国家排名，` +
    `非官方指数，不含综合评分，不含跨国因果结论。`
  );
}
