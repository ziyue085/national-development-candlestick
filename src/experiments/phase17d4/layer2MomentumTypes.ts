/**
 * Phase 17D.4 — Layer 2 发展动能（momentum / change）最小原型类型（curated-only）。
 *
 * 语义预注册冻结（docs/phase17d4/phase17d4-layer2-semantic-preregistration.md）：
 * 直接消费 realDataset.json 的 curated.gdpGrowth 官方年度实际增长率
 * （World Bank WDI NY.GDP.MKTP.KD.ZG），禁止自行差分，禁止任何
 * composite / scoreDBByMode / realScoring / DEFAULT_WEIGHTS / candleService 消费。
 */

import type { DevelopmentLayer } from "../phase17d3/layer1RealTrendTypes";

/** 强制展示标签（缺一即视为契约违约） */
export const LAYER2_MOMENTUM_LABELS = [
  "REAL_WORLD_BANK_PILOT",
  "L2_DEVELOPMENT_MOMENTUM",
  "NOT_OFFICIAL_INDEX",
  "NO_RANKING",
  "NO_COMPOSITE",
] as const;

export type Layer2MomentumLabel = (typeof LAYER2_MOMENTUM_LABELS)[number];

/**
 * 单个年度增长率观测点。
 * value === null 表示缺失（保持 gap，不插值、不填 0）。
 * 负值必须原样保留（负增长语义），禁止 abs/clamp/positive-only。
 */
export interface Layer2SeriesPoint {
  year: number;
  /** curated 官方增长率原值（%），带符号，未标准化、未加权 */
  value: number | null;
  status: string;
  sourceId: string;
  vintage: string;
}

/** 已知断点标注（来自 realDataset.breaks，只读转述，不隐藏） */
export interface Layer2SeriesBreak {
  year: number;
  type: string;
  description: string;
}

export interface Layer2MomentumSeries {
  countryCode: string;
  countryNameZh: string;
  indicatorId: string;
  indicatorNameZh: string;
  indicatorNameEn: string;
  /** 单位固定为 %（官方年度实际增长率） */
  unit: string;
  layer: DevelopmentLayer;
  sourceId: string;
  sourceName: string;
  seriesCode: string;
  vintage: string;
  license: string;
  yearStart: number;
  yearEnd: number;
  /** 年份升序、无重复 */
  points: Layer2SeriesPoint[];
  observedCount: number;
  missingYears: number[];
  /** 负增长年份（带符号值已在 points 内，此处为快速索引） */
  negativeYears: number[];
  breaks: Layer2SeriesBreak[];
  labels: readonly Layer2MomentumLabel[];
}

/** 身份门禁失败时进入 blocked，绝不静默回退到 composite/mock */
export type Layer2MomentumResult =
  | { status: "ok"; series: Layer2MomentumSeries }
  | { status: "blocked"; reasons: string[] };
