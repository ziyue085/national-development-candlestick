/**
 * Phase 17D.3 — Layer 1 真实数据只读 adapter（curated-only）。
 *
 * 唯一职责：从 realDataset.json 的 curated 原值构造 CHN × gdpPerCapita 的
 * Layer 1 typed series（水平/state 表达）。
 *
 * 严格禁止（Phase 17D.3 执行契约冻结）：
 *  - 读取 scoreDBByMode（composite）；
 *  - 调用 realScoring.buildRealScoreDB；
 *  - 使用 DEFAULT_WEIGHTS 或任何权重聚合；
 *  - 经过 candleService / CandlestickChart；
 *  - 标准化、插值、前向/后向填充、把缺失变 0；
 *  - 修改或重新生成 realDataset.json。
 *
 * 身份门禁失败 → { status: "blocked" }，绝不静默回退。
 *
 * indicator→layer 映射说明：indicatorRegistry 缺少 layer 字段（17D.3-A §8.1，
 * D 类迁移）。全局 registry 迁移在本阶段记录为 DEFERRED；此处使用冻结的
 * 局部映射，仅覆盖本阶段消费的指标。
 */

import realJson from "../../data/real/realDataset.json";

import type {
  DevelopmentLayer,
  Layer1RealTrendResult,
  Layer1RealTrendSeries,
  Layer1SeriesBreak,
  Layer1SeriesPoint,
} from "./layer1RealTrendTypes";
import { LAYER1_REAL_TREND_LABELS } from "./layer1RealTrendTypes";

// ── 冻结切片契约（Phase 17D.3 Execution Contract）──────────────────────
export const FROZEN_COUNTRY = "CHN" as const;
export const FROZEN_COUNTRY_NAME_ZH = "中国" as const;
export const FROZEN_INDICATOR = "gdpPerCapita" as const;
export const FROZEN_SOURCE_ID = "WORLD_BANK_WDI" as const;

/** 冻结的局部 indicator→layer 映射（全局 registry 迁移 DEFERRED） */
export const FROZEN_LAYER_MAP: Readonly<Record<string, DevelopmentLayer>> = {
  gdpPerCapita: "level",
};

// ── curated 数据形状（仅声明本 adapter 读取的字段；不声明 scoreDB 结构）──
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

interface CuratedDatasetShape {
  datasetMode: string;
  vintage: string;
  curated: Record<string, Record<string, Record<string, CuratedPointShape>>>;
  sources: Record<string, SourceMetaShape>;
  breaks?: Record<string, BreakShape> | BreakShape[];
}

const REAL_DATASET = realJson as unknown as CuratedDatasetShape;

/**
 * 构造 Layer 1 真实趋势序列（确定性、只读）。
 * @param dataset 可注入数据集（测试用）；默认使用 realDataset.json。
 */
export function buildLayer1RealTrendSeries(
  dataset: CuratedDatasetShape = REAL_DATASET,
): Layer1RealTrendResult {
  const reasons: string[] = [];

  // 1. 数据集身份
  if (dataset.datasetMode !== "realPilot") {
    reasons.push(`datasetMode 身份失败：期望 realPilot，实际 ${String(dataset.datasetMode)}`);
  }
  if (!dataset.curated || typeof dataset.curated !== "object") {
    reasons.push("curated 字段缺失：拒绝从任何其他字段取数");
  }

  // 2. 指标来源身份
  const sourceMeta = dataset.sources?.[FROZEN_INDICATOR];
  if (!sourceMeta) {
    reasons.push(`sources.${FROZEN_INDICATOR} 缺失：无法验证数据来源身份`);
  } else {
    if (sourceMeta.sourceId !== FROZEN_SOURCE_ID) {
      reasons.push(`来源身份失败：期望 ${FROZEN_SOURCE_ID}，实际 ${sourceMeta.sourceId}`);
    }
    if (!sourceMeta.vintage) reasons.push("来源 vintage 缺失");
    if (!sourceMeta.unit) reasons.push("来源 unit 缺失");
    if (!sourceMeta.seriesCode) reasons.push("来源 seriesCode 缺失");
  }

  // 3. layer 映射
  const layer = FROZEN_LAYER_MAP[FROZEN_INDICATOR];
  if (layer !== "level") {
    reasons.push("layer 映射失败：gdpPerCapita 必须冻结为 level（L1）");
  }

  const byCountry = dataset.curated?.[FROZEN_INDICATOR]?.[FROZEN_COUNTRY];
  if (!byCountry || Object.keys(byCountry).length === 0) {
    reasons.push(`curated.${FROZEN_INDICATOR}.${FROZEN_COUNTRY} 无观测数据`);
  }

  if (reasons.length > 0 || !byCountry || !sourceMeta) {
    return { status: "blocked", reasons };
  }

  // 4. 逐点身份核验 + 组装（保持原值，缺失保持 gap）
  const rawPoints = Object.values(byCountry);
  const points: Layer1SeriesPoint[] = [];
  const seenYears = new Set<number>();

  for (const p of rawPoints) {
    if (p.indicatorId !== FROZEN_INDICATOR) {
      reasons.push(`观测点指标身份失败：year=${p.year} indicatorId=${p.indicatorId}`);
      continue;
    }
    if (p.countryCode !== FROZEN_COUNTRY) {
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
      // 原值直通：不标准化、不加权、不插值；null 保持 null
      year: p.year,
      value: typeof p.value === "number" && Number.isFinite(p.value) ? p.value : null,
      status: p.status,
      sourceId: p.sourceId,
      vintage: p.vintage,
    });
  }

  if (reasons.length > 0) {
    return { status: "blocked", reasons };
  }

  // 5. 年份升序
  points.sort((a, b) => a.year - b.year);

  const observed = points.filter((p) => p.value !== null);
  const missingYears = points.filter((p) => p.value === null).map((p) => p.year);

  // 6. 最低观测门槛（契约：≥15 个有效年度观测）
  if (observed.length < 15) {
    return {
      status: "blocked",
      reasons: [`有效观测不足：observed=${observed.length} < 15（契约门槛）`],
    };
  }

  // 7. 已知断点转述（只读，不隐藏；本切片 gdpPerCapita/CHN 当前无记录亦如实为空）
  const breaksRaw: BreakShape[] = Array.isArray(dataset.breaks)
    ? dataset.breaks
    : Object.values(dataset.breaks ?? {});
  const breaks: Layer1SeriesBreak[] = breaksRaw
    .filter((b) => b.indicatorId === FROZEN_INDICATOR && b.countryCode === FROZEN_COUNTRY)
    .map((b) => ({ year: b.year, type: b.type, description: b.description }));

  const series: Layer1RealTrendSeries = {
    countryCode: FROZEN_COUNTRY,
    countryNameZh: FROZEN_COUNTRY_NAME_ZH,
    indicatorId: FROZEN_INDICATOR,
    indicatorNameZh: sourceMeta.displayNameZh,
    indicatorNameEn: sourceMeta.displayNameEn,
    unit: sourceMeta.unit,
    layer,
    sourceId: sourceMeta.sourceId,
    sourceName: sourceMeta.sourceName,
    seriesCode: sourceMeta.seriesCode,
    vintage: sourceMeta.vintage,
    license: sourceMeta.license,
    yearStart: points[0].year,
    yearEnd: points[points.length - 1].year,
    points,
    observedCount: observed.length,
    missingYears,
    breaks,
    labels: LAYER1_REAL_TREND_LABELS,
  };

  return { status: "ok", series };
}

/** 屏幕阅读器/无障碍数据摘要（纯函数，测试可覆盖） */
export function buildLayer1AriaSummary(series: Layer1RealTrendSeries): string {
  const first = series.points.find((p) => p.value !== null);
  const last = [...series.points].reverse().find((p) => p.value !== null);
  const missingText =
    series.missingYears.length === 0
      ? "无缺失年份"
      : `缺失年份：${series.missingYears.join("、")}（保持空缺，不插值）`;
  return (
    `${series.countryNameZh}${series.indicatorNameZh}（${series.unit}），` +
    `${series.yearStart}至${series.yearEnd}年，共 ${series.observedCount} 个有效观测，${missingText}。` +
    `${first ? `${first.year}年约 ${Math.round(first.value ?? 0)}，` : ""}` +
    `${last ? `${last.year}年约 ${Math.round(last.value ?? 0)}。` : ""}` +
    `数据来源 ${series.sourceName}（${series.seriesCode}，vintage ${series.vintage}）。` +
    `本图为 Layer 1 国家发展水平真实数据研究原型，非官方指数，不含排名，不含综合评分。`
  );
}
