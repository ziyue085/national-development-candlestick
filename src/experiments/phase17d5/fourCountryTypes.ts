/**
 * Phase 17D.5 — 四国分层真实数据扩展类型（curated-only）。
 *
 * 预注册冻结（docs/phase17d5/phase17d5-preregistration.md）：
 *  - 四国：CHN / USA / JPN / IND，国家选择器单选查看，默认 CHN；
 *  - Layer 1（state）：gdpPerCapita（可选第二指标 lifeExpectancy，独立单位与轴）；
 *  - Layer 2（change）：gdpGrowth（官方年率，零轴柱状，禁止差分/平滑/OHLC）；
 *  - 不排名、不 composite、不评分、不 NDRI、无跨国因果解释；
 *  - 身份门禁失败 → blocked，绝不静默回退 mock/CHN/composite。
 */

import type { DevelopmentLayer } from "../phase17d3/layer1RealTrendTypes";

/** 支持的国家（冻结，无排序语义，展示顺序 = 声明顺序） */
export const SUPPORTED_COUNTRIES = ["CHN", "USA", "JPN", "IND"] as const;
export type SupportedCountry = (typeof SUPPORTED_COUNTRIES)[number];

export const COUNTRY_NAMES_ZH: Readonly<Record<SupportedCountry, string>> = {
  CHN: "中国",
  USA: "美国",
  JPN: "日本",
  IND: "印度",
};

/** 支持的指标（冻结局部映射；全局 registry.layer 补全仍 DEFERRED） */
export const SUPPORTED_METRICS = ["gdpPerCapita", "gdpGrowth", "lifeExpectancy"] as const;
export type SupportedMetric = (typeof SUPPORTED_METRICS)[number];

export const METRIC_LAYER_MAP: Readonly<Record<SupportedMetric, DevelopmentLayer>> = {
  gdpPerCapita: "level",
  gdpGrowth: "momentum",
  lifeExpectancy: "level",
};

/** 每个指标的冻结身份契约（source identity 门禁） */
export interface MetricIdentityContract {
  seriesCode: string;
  sourceId: string;
  unit: string;
}

export const METRIC_IDENTITY: Readonly<Record<SupportedMetric, MetricIdentityContract>> = {
  gdpPerCapita: {
    seriesCode: "NY.GDP.PCAP.KD",
    sourceId: "WORLD_BANK_WDI",
    unit: "constant 2015 US$",
  },
  gdpGrowth: {
    seriesCode: "NY.GDP.MKTP.KD.ZG",
    sourceId: "WORLD_BANK_WDI",
    unit: "%",
  },
  lifeExpectancy: {
    seriesCode: "SP.DYN.LE00.IN",
    sourceId: "WORLD_BANK_WDI",
    unit: "years",
  },
};

/** 强制展示标签（通用，缺一即契约违约） */
export const FOUR_COUNTRY_MANDATORY_LABELS = [
  "REAL_WORLD_BANK_PILOT",
  "LAYER_NATIVE_VIEW",
  "NOT_OFFICIAL_INDEX",
  "NO_RANKING",
  "NO_COMPOSITE",
  "NO_CAUSAL_CLAIM",
] as const;

/** Layer 专属附加标签 */
export const LAYER1_EXTRA_LABELS = ["L1_DEVELOPMENT_LEVEL", "STATE_NOT_MOMENTUM"] as const;
export const LAYER2_EXTRA_LABELS = [
  "L2_DEVELOPMENT_MOMENTUM",
  "ANNUAL_RATE_NOT_LEVEL",
  "NOT_FINANCIAL_CANDLE",
] as const;

/** 单个观测点。value === null 表示缺失（保 gap）；负值/0 原样保留。 */
export interface LayerNativePoint {
  year: number;
  value: number | null;
  status: string;
  sourceId: string;
  vintage: string;
}

export interface LayerNativeBreak {
  year: number;
  type: string;
  description: string;
}

/** adapter 输出契约（预注册第 4 节） */
export interface LayerNativeSeries {
  country: SupportedCountry;
  countryName: string;
  layer: DevelopmentLayer;
  metricKey: SupportedMetric;
  metricName: string;
  metricNameEn: string;
  seriesCode: string;
  unit: string;
  source: string;
  sourceName: string;
  vintage: string;
  license: string;
  startYear: number;
  endYear: number;
  observedCount: number;
  missingYears: number[];
  negativeYears: number[];
  zeroYears: number[];
  breaks: LayerNativeBreak[];
  points: LayerNativePoint[];
  mandatoryLabels: readonly string[];
  warnings: string[];
}

/** 身份失败 → blocked（记录 country × metric 与原因），不静默回退 */
export type LayerNativeResult =
  | { status: "ok"; series: LayerNativeSeries }
  | { status: "blocked"; country: string; metricKey: string; reasons: string[] };
