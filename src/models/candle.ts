import type { HistoricalEvent } from "./event";

export type CandleTrend =
  | "strongExpansion"
  | "expansion"
  | "sideways"
  | "contraction"
  | "strongContraction"
  | "insufficient";

export type VolumeDirection = "constructive" | "destructive" | "mixed";

export type ConfidenceLevel = "high" | "mediumHigh" | "medium" | "mediumLow" | "low";

/** 发展阶段识别结果（多指标规则分类器输出） */
export type DevelopmentRegime =
  | "rapidIndustrialization"
  | "highGrowth"
  | "stableDevelopment"
  | "structuralTransformation"
  | "overheating"
  | "stagflation"
  | "debtDrivenGrowth"
  | "demographicDividend"
  | "demographicPressure"
  | "institutionalCrisis"
  | "externalShock"
  | "recovery"
  | "longTermStagnation"
  | "stateCapacityExpansion"
  | "stateCapacityDecline"
  | "unclassified";

/** Volume 构成拆解：各成分均为 0-100 的强度分量（部分为演示映射） */
export interface VolumeBreakdown {
  economicVolatility: number;
  policyChangeIntensity: number;
  institutionalChangeIntensity: number;
  externalShockIntensity: number;
  industrialTransformation: number;
  socialMobilizationIntensity: number;
}

/** 阶段识别的证据结构：可解释、可反驳，避免无据强行分类 */
export interface RegimeEvidence {
  matchedRules: string[];
  supportingMetrics: Array<{ metric: string; value: number; threshold: number }>;
  conflictingEvidence: string[];
  confidence: number;
}

export interface DimensionContribution {
  dimension: string;
  contribution: number;
  direction: "positive" | "negative" | "neutral";
}

/** 一根国家发展 K 线（一个时间周期） */
export interface DevelopmentCandle {
  id: string;
  countryCode: string;
  startYear: number;
  endYear: number;
  open: number;
  close: number;
  high: number;
  low: number;
  volume: number;
  volumeDirection: VolumeDirection;
  /** Volume 的构成拆解（点击 K 线可见） */
  volumeBreakdown: VolumeBreakdown;
  trend: CandleTrend;
  confidence: ConfidenceLevel;
  /** 0-1 */
  dataCoverage: number;
  /** 0-1 估算（插值/推算）数据占比 */
  estimatedRatio: number;
  /** 窗口内首个有有效数据的年份（情况 B：不得从无数据年取 open） */
  validDataStartYear: number;
  /** 窗口内最后一个有有效数据的年份 */
  validDataEndYear: number;
  dimensionScores: Record<string, number>;
  contributions: DimensionContribution[];
  events: HistoricalEvent[];
  notes: string[];
  regime: DevelopmentRegime;
  /** 阶段分类触发依据（可解释性） */
  regimeReasons: string[];
  /** 阶段识别的证据结构 */
  regimeEvidence: RegimeEvidence;
  /** 规则模板生成的阶段结论文本 */
  stageNote: string;
  /** 风险提示列表 */
  risks: string[];
}
