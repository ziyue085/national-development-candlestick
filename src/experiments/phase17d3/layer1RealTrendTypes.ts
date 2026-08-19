/**
 * Phase 17D.3 — Layer 1 真实数据最小原型类型（curated-only）。
 *
 * 定位：Phase 17D.2 架构冻结后的第一次真实数据重新表达验证。
 * 数据只来自 realDataset.json 的 curated 原值，禁止任何 composite /
 * scoreDBByMode / realScoring / DEFAULT_WEIGHTS / candleService 消费。
 */

/** 17D.2 三层归属（本阶段仅使用 level；映射冻结在 adapter 内，registry 全局迁移 DEFERRED） */
export type DevelopmentLayer = "level" | "momentum" | "redemption";

/** 强制展示标签（缺一即视为契约违约） */
export const LAYER1_REAL_TREND_LABELS = [
  "REAL_WORLD_BANK_PILOT",
  "L1_DEVELOPMENT_LEVEL",
  "NOT_OFFICIAL_INDEX",
  "NO_RANKING",
  "NO_COMPOSITE",
] as const;

export type Layer1RealTrendLabel = (typeof LAYER1_REAL_TREND_LABELS)[number];

/** 单个年度观测点：value === null 表示缺失（保持 gap，不插值、不填 0） */
export interface Layer1SeriesPoint {
  year: number;
  /** curated 原值，未标准化、未加权 */
  value: number | null;
  /** 观测状态（例如 officialUnspecified） */
  status: string;
  sourceId: string;
  vintage: string;
}

/** 已知断点标注（来自 realDataset.breaks，只读转述，不隐藏） */
export interface Layer1SeriesBreak {
  year: number;
  type: string;
  description: string;
}

export interface Layer1RealTrendSeries {
  countryCode: string;
  countryNameZh: string;
  indicatorId: string;
  indicatorNameZh: string;
  indicatorNameEn: string;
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
  points: Layer1SeriesPoint[];
  observedCount: number;
  missingYears: number[];
  breaks: Layer1SeriesBreak[];
  labels: readonly Layer1RealTrendLabel[];
}

/** 身份门禁失败时进入 blocked，绝不静默回退到 composite/mock */
export type Layer1RealTrendResult =
  | { status: "ok"; series: Layer1RealTrendSeries }
  | { status: "blocked"; reasons: string[] };
