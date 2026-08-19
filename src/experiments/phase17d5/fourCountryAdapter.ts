/**
 * Phase 17D.5 — 四国分层只读 adapter（curated → country → metric → layer-native series）。
 *
 * 原则（预注册冻结）：
 *  - 只读、确定性；不修改 realDataset；不下载；不标准化；不加权；不插值；
 *    不平滑；不差分；不计算排名；不计算 composite；
 *  - 缺失保 null/gap；原值保留；负值保留；0 保留；
 *  - 身份门禁失败 → blocked（country × metric 粒度），不静默 fallback 到 CHN/mock/composite；
 *  - 禁止消费 scoreDBByMode / realScoring / DEFAULT_WEIGHTS / composite /
 *    candleService / CandlestickChart / Bridge1。
 */

import realJson from "../../data/real/realDataset.json";

import type {
  LayerNativeBreak,
  LayerNativePoint,
  LayerNativeResult,
  LayerNativeSeries,
  SupportedCountry,
  SupportedMetric,
} from "./fourCountryTypes";
import {
  COUNTRY_NAMES_ZH,
  FOUR_COUNTRY_MANDATORY_LABELS,
  LAYER1_EXTRA_LABELS,
  LAYER2_EXTRA_LABELS,
  METRIC_IDENTITY,
  METRIC_LAYER_MAP,
  SUPPORTED_COUNTRIES,
  SUPPORTED_METRICS,
} from "./fourCountryTypes";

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

export interface CuratedDatasetShape {
  datasetMode: string;
  vintage: string;
  curated: Record<string, Record<string, Record<string, CuratedPointShape>>>;
  sources: Record<string, SourceMetaShape>;
  breaks?: Record<string, BreakShape> | BreakShape[];
}

const REAL_DATASET = realJson as unknown as CuratedDatasetShape;

/** 契约门槛：每个 country × metric 至少 15 个有效观测 */
export const MIN_OBSERVED = 15;

/**
 * 构造某国某指标的 layer-native series（确定性、只读）。
 * @param country 四国之一（编译期约束）
 * @param metricKey 支持指标之一
 * @param dataset 可注入数据集（测试用）；默认 realDataset.json
 */
export function buildLayerNativeSeries(
  country: SupportedCountry,
  metricKey: SupportedMetric,
  dataset: CuratedDatasetShape = REAL_DATASET,
): LayerNativeResult {
  const reasons: string[] = [];
  const blocked = (): LayerNativeResult => ({ status: "blocked", country, metricKey, reasons });

  // 1. 参数域（运行时防御，防止字符串越权传入）
  if (!(SUPPORTED_COUNTRIES as readonly string[]).includes(country)) {
    reasons.push(`国家超出冻结域：${String(country)}`);
  }
  if (!(SUPPORTED_METRICS as readonly string[]).includes(metricKey)) {
    reasons.push(`指标超出冻结域：${String(metricKey)}`);
  }
  if (reasons.length > 0) return blocked();

  // 2. 数据集身份
  if (dataset.datasetMode !== "realPilot") {
    reasons.push(`datasetMode 身份失败：期望 realPilot，实际 ${String(dataset.datasetMode)}`);
  }
  if (!dataset.curated || typeof dataset.curated !== "object") {
    reasons.push("curated 字段缺失：拒绝从任何其他字段取数");
  }

  // 3. 指标来源身份（冻结契约逐项核验）
  const identity = METRIC_IDENTITY[metricKey];
  const sourceMeta = dataset.sources?.[metricKey];
  if (!sourceMeta) {
    reasons.push(`sources.${metricKey} 缺失：无法验证数据来源身份`);
  } else {
    if (sourceMeta.sourceId !== identity.sourceId) {
      reasons.push(`来源身份失败：期望 ${identity.sourceId}，实际 ${sourceMeta.sourceId}`);
    }
    if (sourceMeta.seriesCode !== identity.seriesCode) {
      reasons.push(`series code 身份失败：期望 ${identity.seriesCode}，实际 ${sourceMeta.seriesCode}`);
    }
    if (sourceMeta.unit !== identity.unit) {
      reasons.push(`单位身份失败：期望 ${identity.unit}，实际 ${sourceMeta.unit}`);
    }
    if (!sourceMeta.vintage) reasons.push("来源 vintage 缺失");
    if (!sourceMeta.license) reasons.push("来源 license 缺失");
  }

  const byCountry = dataset.curated?.[metricKey]?.[country];
  if (!byCountry || Object.keys(byCountry).length === 0) {
    reasons.push(`curated.${metricKey}.${country} 无观测数据`);
  }

  if (reasons.length > 0 || !byCountry || !sourceMeta) return blocked();

  // 4. 逐点身份核验 + 组装（原值直通；缺失保 gap；负值/0 保留）
  const points: LayerNativePoint[] = [];
  const seenYears = new Set<number>();

  for (const p of Object.values(byCountry)) {
    if (p.indicatorId !== metricKey) {
      reasons.push(`观测点指标身份失败：year=${p.year} indicatorId=${p.indicatorId}`);
      continue;
    }
    if (p.countryCode !== country) {
      reasons.push(`观测点国家身份失败：year=${p.year} countryCode=${p.countryCode}`);
      continue;
    }
    if (!Number.isInteger(p.year)) {
      reasons.push(`观测点年份非法：${String(p.year)}`);
      continue;
    }
    if (seenYears.has(p.year)) {
      reasons.push(`重复年份：${p.year}`);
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

  if (reasons.length > 0) return blocked();

  // 5. 年份升序（确定性排序，非按值排序）
  points.sort((a, b) => a.year - b.year);

  const observed = points.filter((p) => p.value !== null);
  const missingYears = points.filter((p) => p.value === null).map((p) => p.year);
  const negativeYears = points
    .filter((p) => p.value !== null && (p.value as number) < 0)
    .map((p) => p.year);
  const zeroYears = points.filter((p) => p.value === 0).map((p) => p.year);

  // 6. 最低观测门槛
  if (observed.length < MIN_OBSERVED) {
    reasons.push(`有效观测不足：observed=${observed.length} < ${MIN_OBSERVED}（契约门槛）`);
    return blocked();
  }

  // 7. 已知断点转述（只读，不隐藏）
  const breaksRaw: BreakShape[] = Array.isArray(dataset.breaks)
    ? dataset.breaks
    : Object.values(dataset.breaks ?? {});
  const breaks: LayerNativeBreak[] = breaksRaw
    .filter((b) => b.indicatorId === metricKey && b.countryCode === country)
    .map((b) => ({ year: b.year, type: b.type, description: b.description }));

  const layer = METRIC_LAYER_MAP[metricKey];
  const extraLabels = layer === "momentum" ? LAYER2_EXTRA_LABELS : LAYER1_EXTRA_LABELS;

  const warnings: string[] = [];
  if (missingYears.length > 0) {
    warnings.push(`存在缺失年份（保持 gap，不插值）：${missingYears.join("、")}`);
  }
  if (breaks.length > 0) {
    warnings.push(`存在已知数据断点 ${breaks.length} 处（如实转述，不平滑）`);
  }

  const series: LayerNativeSeries = {
    country,
    countryName: COUNTRY_NAMES_ZH[country],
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
    negativeYears,
    zeroYears,
    breaks,
    points,
    mandatoryLabels: [...FOUR_COUNTRY_MANDATORY_LABELS, ...extraLabels],
    warnings,
  };

  return { status: "ok", series };
}

/** 屏幕阅读器摘要（纯函数）。明确"单国查看、不构成排名"。 */
export function buildFourCountryAriaSummary(series: LayerNativeSeries): string {
  const first = series.points.find((p) => p.value !== null);
  const last = [...series.points].reverse().find((p) => p.value !== null);
  const missingText =
    series.missingYears.length === 0
      ? "无缺失年份"
      : `缺失年份：${series.missingYears.join("、")}（保持空缺，不插值）`;
  const layerText =
    series.layer === "momentum"
      ? "Layer 2 发展动能（年度变化率，零轴表达）"
      : "Layer 1 发展水平（状态趋势）";
  return (
    `当前查看国家：${series.countryName}。${series.metricName}（${series.unit}），` +
    `${series.startYear}至${series.endYear}年，共 ${series.observedCount} 个有效观测，${missingText}。` +
    `${first ? `${first.year}年约 ${(first.value ?? 0).toFixed(1)}，` : ""}` +
    `${last ? `${last.year}年约 ${(last.value ?? 0).toFixed(1)}。` : ""}` +
    `数据来源 ${series.sourceName}（${series.seriesCode}，vintage ${series.vintage}）。` +
    `本视图为${layerText}真实数据研究原型，单国选择式查看，不构成国家排名，` +
    `非官方指数，不含综合评分，不含跨国因果结论。`
  );
}
