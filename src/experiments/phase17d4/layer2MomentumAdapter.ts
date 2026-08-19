/**
 * Phase 17D.4 — Layer 2 发展动能只读 adapter（curated-only）。
 *
 * 唯一职责：从 realDataset.json 的 curated.gdpGrowth 官方年度实际增长率
 * （World Bank WDI NY.GDP.MKTP.KD.ZG）构造 CHN 的 Layer 2 typed series
 * （change/momentum 表达）。
 *
 * 语义预注册冻结（实现前，docs/phase17d4/phase17d4-layer2-semantic-preregistration.md）：
 *  - 直接消费官方增长率序列，禁止自行对 gdpPerCapita 差分/求增长率；
 *  - 负值必须原样保留（负增长），禁止 abs / clamp / positive-only；
 *  - 缺失保持 gap，不插值、不填 0；
 *  - 禁止 scoreDBByMode / realScoring / DEFAULT_WEIGHTS / candleService /
 *    CandlestickChart / composite 消费；
 *  - 身份门禁失败 → { status: "blocked" }，绝不静默回退。
 */

import realJson from "../../data/real/realDataset.json";

import type { DevelopmentLayer } from "../phase17d3/layer1RealTrendTypes";
import type {
  Layer2MomentumResult,
  Layer2MomentumSeries,
  Layer2SeriesBreak,
  Layer2SeriesPoint,
} from "./layer2MomentumTypes";
import { LAYER2_MOMENTUM_LABELS } from "./layer2MomentumTypes";

// ── 冻结切片契约（Phase 17D.4 预注册）────────────────────────────────
export const FROZEN_COUNTRY = "CHN" as const;
export const FROZEN_COUNTRY_NAME_ZH = "中国" as const;
export const FROZEN_INDICATOR = "gdpGrowth" as const;
export const FROZEN_SOURCE_ID = "WORLD_BANK_WDI" as const;
export const FROZEN_SERIES_CODE = "NY.GDP.MKTP.KD.ZG" as const;

/** 冻结的局部 indicator→layer 映射（全局 registry 迁移仍 DEFERRED） */
export const FROZEN_LAYER_MAP: Readonly<Record<string, DevelopmentLayer>> = {
  gdpGrowth: "momentum",
};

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

interface CuratedDatasetShape {
  datasetMode: string;
  vintage: string;
  curated: Record<string, Record<string, Record<string, CuratedPointShape>>>;
  sources: Record<string, SourceMetaShape>;
  breaks?: Record<string, BreakShape> | BreakShape[];
}

const REAL_DATASET = realJson as unknown as CuratedDatasetShape;

/**
 * 构造 Layer 2 发展动能序列（确定性、只读）。
 * @param dataset 可注入数据集（测试用）；默认使用 realDataset.json。
 */
export function buildLayer2MomentumSeries(
  dataset: CuratedDatasetShape = REAL_DATASET,
): Layer2MomentumResult {
  const reasons: string[] = [];

  // 1. 数据集身份
  if (dataset.datasetMode !== "realPilot") {
    reasons.push(`datasetMode 身份失败：期望 realPilot，实际 ${String(dataset.datasetMode)}`);
  }
  if (!dataset.curated || typeof dataset.curated !== "object") {
    reasons.push("curated 字段缺失：拒绝从任何其他字段取数");
  }

  // 2. 指标来源身份（官方增长率序列，禁止自行差分的前提）
  const sourceMeta = dataset.sources?.[FROZEN_INDICATOR];
  if (!sourceMeta) {
    reasons.push(`sources.${FROZEN_INDICATOR} 缺失：无法验证数据来源身份`);
  } else {
    if (sourceMeta.sourceId !== FROZEN_SOURCE_ID) {
      reasons.push(`来源身份失败：期望 ${FROZEN_SOURCE_ID}，实际 ${sourceMeta.sourceId}`);
    }
    if (sourceMeta.seriesCode !== FROZEN_SERIES_CODE) {
      reasons.push(
        `series code 身份失败：期望 ${FROZEN_SERIES_CODE}（官方实际增长率），实际 ${sourceMeta.seriesCode}`,
      );
    }
    if (sourceMeta.unit !== "%") {
      reasons.push(`单位身份失败：期望 %（年度实际增长率），实际 ${sourceMeta.unit}`);
    }
    if (!sourceMeta.vintage) reasons.push("来源 vintage 缺失");
  }

  // 3. layer 映射（L2 = momentum/change）
  const layer = FROZEN_LAYER_MAP[FROZEN_INDICATOR];
  if (layer !== "momentum") {
    reasons.push("layer 映射失败：gdpGrowth 必须冻结为 momentum（L2）");
  }

  const byCountry = dataset.curated?.[FROZEN_INDICATOR]?.[FROZEN_COUNTRY];
  if (!byCountry || Object.keys(byCountry).length === 0) {
    reasons.push(`curated.${FROZEN_INDICATOR}.${FROZEN_COUNTRY} 无观测数据`);
  }

  if (reasons.length > 0 || !byCountry || !sourceMeta) {
    return { status: "blocked", reasons };
  }

  // 4. 逐点身份核验 + 组装（带符号原值直通；缺失保持 gap）
  const rawPoints = Object.values(byCountry);
  const points: Layer2SeriesPoint[] = [];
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
      // 带符号原值直通：负增长保留负号；null 保持 null；不 abs、不 clamp、不填 0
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
  const negativeYears = points
    .filter((p) => p.value !== null && (p.value as number) < 0)
    .map((p) => p.year);

  // 6. 最低观测门槛（契约：≥15 个有效年度观测）
  if (observed.length < 15) {
    return {
      status: "blocked",
      reasons: [`有效观测不足：observed=${observed.length} < 15（契约门槛）`],
    };
  }

  // 7. 已知断点转述（只读，不隐藏）
  const breaksRaw: BreakShape[] = Array.isArray(dataset.breaks)
    ? dataset.breaks
    : Object.values(dataset.breaks ?? {});
  const breaks: Layer2SeriesBreak[] = breaksRaw
    .filter((b) => b.indicatorId === FROZEN_INDICATOR && b.countryCode === FROZEN_COUNTRY)
    .map((b) => ({ year: b.year, type: b.type, description: b.description }));

  const series: Layer2MomentumSeries = {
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
    negativeYears,
    breaks,
    labels: LAYER2_MOMENTUM_LABELS,
  };

  return { status: "ok", series };
}

/** 屏幕阅读器/无障碍数据摘要（纯函数，测试可覆盖） */
export function buildLayer2AriaSummary(series: Layer2MomentumSeries): string {
  const first = series.points.find((p) => p.value !== null);
  const last = [...series.points].reverse().find((p) => p.value !== null);
  const missingText =
    series.missingYears.length === 0
      ? "无缺失年份"
      : `缺失年份：${series.missingYears.join("、")}（保持空缺，不插值）`;
  const negativeText =
    series.negativeYears.length === 0
      ? "全期无负增长年份"
      : `负增长年份：${series.negativeYears.join("、")}（负值原样保留）`;
  return (
    `${series.countryNameZh}${series.indicatorNameZh}（${series.unit}，官方年度实际增长率），` +
    `${series.yearStart}至${series.yearEnd}年，共 ${series.observedCount} 个有效观测，${missingText}，${negativeText}。` +
    `${first ? `${first.year}年约 ${(first.value ?? 0).toFixed(1)}%，` : ""}` +
    `${last ? `${last.year}年约 ${(last.value ?? 0).toFixed(1)}%。` : ""}` +
    `数据来源 ${series.sourceName}（${series.seriesCode}，vintage ${series.vintage}）。` +
    `本图为 Layer 2 国家发展动能真实数据研究原型（零轴柱状，change 表达），非官方指数，不含排名，不含综合评分。`
  );
}
