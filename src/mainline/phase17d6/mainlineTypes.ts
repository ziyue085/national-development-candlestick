/**
 * Phase 17D.6 — 分层真实主线 Pilot 类型契约（curated-only）。
 *
 * 预注册冻结（docs/phase17d6/phase17d6-preregistration.md）：
 *  - 四国：CHN / USA / JPN / IND，单国查看，默认 CHN；
 *  - Layer 1（state）：gdpPerCapita / lifeExpectancy / infantMortality /
 *    fertilityRate / industryShare（一次一个指标，不混轴）；
 *  - Layer 2（change）：gdpGrowth（官方年率，零轴表达，禁止差分/平滑/OHLC）；
 *  - 反向指标（infantMortality）原值保留，不反转、不打分；
 *  - 不排名、不 composite、不评分、不 NDRI、无跨国因果解释、无静默回退。
 */

/** 支持的国家（冻结，无排序语义，展示顺序 = 声明顺序） */
export const MAINLINE_COUNTRIES = ["CHN", "USA", "JPN", "IND"] as const;
export type MainlineCountry = (typeof MAINLINE_COUNTRIES)[number];

export const MAINLINE_COUNTRY_NAMES_ZH: Readonly<Record<MainlineCountry, string>> = {
  CHN: "中国",
  USA: "美国",
  JPN: "日本",
  IND: "印度",
};

/** Layer 域（冻结；Layer 3 兑现层 OUT_OF_SCOPE，保留 Research Lab） */
export const MAINLINE_LAYERS = ["L1_DEVELOPMENT_LEVEL", "L2_DEVELOPMENT_MOMENTUM"] as const;
export type MainlineLayer = (typeof MAINLINE_LAYERS)[number];

export const LAYER_NAMES_ZH: Readonly<Record<MainlineLayer, string>> = {
  L1_DEVELOPMENT_LEVEL: "Layer 1 · 发展水平（state）",
  L2_DEVELOPMENT_MOMENTUM: "Layer 2 · 发展动能（change）",
};

/** 支持的指标（冻结局部映射；全局 registry.layer 迁移 DEFERRED） */
export const MAINLINE_METRICS = [
  "gdpPerCapita",
  "lifeExpectancy",
  "infantMortality",
  "fertilityRate",
  "industryShare",
  "gdpGrowth",
] as const;
export type MainlineMetric = (typeof MAINLINE_METRICS)[number];

export const METRIC_TO_LAYER: Readonly<Record<MainlineMetric, MainlineLayer>> = {
  gdpPerCapita: "L1_DEVELOPMENT_LEVEL",
  lifeExpectancy: "L1_DEVELOPMENT_LEVEL",
  infantMortality: "L1_DEVELOPMENT_LEVEL",
  fertilityRate: "L1_DEVELOPMENT_LEVEL",
  industryShare: "L1_DEVELOPMENT_LEVEL",
  gdpGrowth: "L2_DEVELOPMENT_MOMENTUM",
};

/** 每层可选指标（顺序 = 展示顺序，无排序语义） */
export const LAYER_METRICS: Readonly<Record<MainlineLayer, readonly MainlineMetric[]>> = {
  L1_DEVELOPMENT_LEVEL: [
    "gdpPerCapita",
    "lifeExpectancy",
    "infantMortality",
    "fertilityRate",
    "industryShare",
  ],
  L2_DEVELOPMENT_MOMENTUM: ["gdpGrowth"],
};

/** 每层默认指标（切层时重置，不静默保留无效 metric） */
export const LAYER_DEFAULT_METRIC: Readonly<Record<MainlineLayer, MainlineMetric>> = {
  L1_DEVELOPMENT_LEVEL: "gdpPerCapita",
  L2_DEVELOPMENT_MOMENTUM: "gdpGrowth",
};

/**
 * 方向性声明（仅供文案转述"通常解释方向"；禁止用于反转、打分、排名或颜色优劣）。
 */
export type Directionality =
  | "HIGHER_COMMONLY_READ_AS_HIGHER_LEVEL"
  | "HIGHER_COMMONLY_READ_AS_LONGER_LIFE"
  | "INVERSE_LOWER_COMMONLY_READ_AS_BETTER_SURVIVAL"
  | "NO_DEFAULT_VALUE_DIRECTION"
  | "SIGNED_ANNUAL_RATE_FACTUAL";

export const METRIC_DIRECTIONALITY: Readonly<Record<MainlineMetric, Directionality>> = {
  gdpPerCapita: "HIGHER_COMMONLY_READ_AS_HIGHER_LEVEL",
  lifeExpectancy: "HIGHER_COMMONLY_READ_AS_LONGER_LIFE",
  infantMortality: "INVERSE_LOWER_COMMONLY_READ_AS_BETTER_SURVIVAL",
  fertilityRate: "NO_DEFAULT_VALUE_DIRECTION",
  industryShare: "NO_DEFAULT_VALUE_DIRECTION",
  gdpGrowth: "SIGNED_ANNUAL_RATE_FACTUAL",
};

/** 方向性中文转述（事实描述，非价值判断） */
export const DIRECTIONALITY_NOTES_ZH: Readonly<Record<Directionality, string>> = {
  HIGHER_COMMONLY_READ_AS_HIGHER_LEVEL:
    "该指标通常被解释为数值越高、发展水平越高；本视图不据此作国家优劣判断。",
  HIGHER_COMMONLY_READ_AS_LONGER_LIFE:
    "该指标通常被解释为数值越高、预期寿命越长；本视图不据此作国家优劣判断。",
  INVERSE_LOWER_COMMONLY_READ_AS_BETTER_SURVIVAL:
    "反向指标：通常被解释为数值越低、婴儿存活状况越好。本视图保留原值，不反转、不评分、不作优劣判断。",
  NO_DEFAULT_VALUE_DIRECTION:
    "该指标无默认价值方向：数值高低本身不构成优劣判断，仅描述结构或状态。",
  SIGNED_ANNUAL_RATE_FACTUAL:
    "官方年度增长率：正负号为事实记录（正=正增长、负=负增长），不构成好坏判断。",
};

/** 冻结身份契约（source identity 门禁；与 curated 审计一致） */
export interface MainlineIdentityContract {
  seriesCode: string;
  sourceId: string;
  unit: string;
}

export const MAINLINE_METRIC_IDENTITY: Readonly<Record<MainlineMetric, MainlineIdentityContract>> = {
  gdpPerCapita: { seriesCode: "NY.GDP.PCAP.KD", sourceId: "WORLD_BANK_WDI", unit: "constant 2015 US$" },
  lifeExpectancy: { seriesCode: "SP.DYN.LE00.IN", sourceId: "WORLD_BANK_WDI", unit: "years" },
  infantMortality: { seriesCode: "SP.DYN.IMRT.IN", sourceId: "WORLD_BANK_WDI", unit: "per 1,000 live births" },
  fertilityRate: { seriesCode: "SP.DYN.TFRT.IN", sourceId: "WORLD_BANK_WDI", unit: "births per woman" },
  industryShare: { seriesCode: "NV.IND.TOTL.ZS", sourceId: "WORLD_BANK_WDI", unit: "%" },
  gdpGrowth: { seriesCode: "NY.GDP.MKTP.KD.ZG", sourceId: "WORLD_BANK_WDI", unit: "%" },
};

/** 强制机器标签（通用） */
export const MAINLINE_MANDATORY_LABELS = [
  "REAL_WORLD_BANK_PILOT",
  "LAYER_NATIVE_VIEW",
  "NOT_OFFICIAL_INDEX",
  "NO_RANKING",
  "NO_COMPOSITE",
  "NO_CAUSAL_CLAIM",
] as const;

export const MAINLINE_L1_LABELS = ["L1_DEVELOPMENT_LEVEL", "STATE_NOT_MOMENTUM"] as const;
export const MAINLINE_L2_LABELS = [
  "L2_DEVELOPMENT_MOMENTUM",
  "ANNUAL_RATE_NOT_LEVEL",
  "NOT_FINANCIAL_CANDLE",
] as const;

/** 单个观测点。value === null 表示缺失（保 gap）；负值/0 原样保留。 */
export interface MainlinePoint {
  year: number;
  value: number | null;
  status: string;
  sourceId: string;
  vintage: string;
}

export interface MainlineBreak {
  year: number;
  type: string;
  description: string;
}

/** 统一 typed adapter 输出契约 */
export interface MainlineSeries {
  countryCode: MainlineCountry;
  countryName: string;
  layer: MainlineLayer;
  metricKey: MainlineMetric;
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
  duplicateYears: number[];
  breaks: MainlineBreak[];
  points: MainlinePoint[];
  negativeYears: number[];
  zeroYears: number[];
  directionality: Directionality;
  mandatoryLabels: readonly string[];
  warnings: string[];
}

export type MainlineBlockedStatus =
  | "BLOCKED_IDENTITY"
  | "BLOCKED_COVERAGE"
  | "BLOCKED_UNSUPPORTED_LAYER"
  | "BLOCKED_UNSUPPORTED_COUNTRY_METRIC";

/** blocked 不静默回退：记录组合与原因 */
export type MainlineResult =
  | { status: "READY"; series: MainlineSeries }
  | {
      status: MainlineBlockedStatus;
      country: string;
      layer: string;
      metricKey: string;
      reasons: string[];
    };
