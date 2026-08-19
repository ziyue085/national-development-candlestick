/**
 * Phase 17D.7 — 跨国描述比较（实验）类型契约。
 *
 * 预注册冻结规则：
 *  - 仅 COMPARABLE_FOR_DESCRIPTIVE_VIEW 指标可进入比较视图；
 *  - 国家顺序固定（CHN → USA → JPN → IND），不按值排序；
 *  - 同指标、同 unit、同 source、同 vintage、同时间范围；
 *  - 禁止排名、排序、标准化、指数化、z-score、min-max、雷达图；
 *  - 比较实验默认关闭，需用户主动 opt-in；
 *  - 不产生 ranking / score / composite / NDRI / 因果解释。
 */

import type { MainlineCountry, MainlineMetric } from "../phase17d6/mainlineTypes";

/** 可比性状态域 */
export type ComparabilityStatus =
  | "COMPARABLE_FOR_DESCRIPTIVE_VIEW"
  | "PARTIALLY_COMPARABLE"
  | "NOT_COMPARABLE_IDENTITY"
  | "NOT_COMPARABLE_UNIT"
  | "NOT_COMPARABLE_COVERAGE"
  | "DEFERRED_BREAKS";

/** 比较视图支持的国家（冻结顺序，非排序） */
export const COMPARISON_COUNTRIES = ["CHN", "USA", "JPN", "IND"] as const;
export type ComparisonCountry = (typeof COMPARISON_COUNTRIES)[number];

/** 逐指标可比性审计结果 */
export interface ComparableMetricAudit {
  metricKey: MainlineMetric;
  status: ComparabilityStatus;
  seriesCode: string;
  unit: string;
  source: string;
  vintage: string;
  overlapStart: number;
  overlapEnd: number;
  overlapLen: number;
  countryObserved: Record<ComparisonCountry, number>;
  countryMissing: Record<ComparisonCountry, number[]>;
  countryBreaks: Record<ComparisonCountry, number>;
  countryWarnings: Record<ComparisonCountry, string[]>;
  limitationNotes: string[];
}

/** 过滤后的比较点 */
export interface ComparisonPoint {
  year: number;
  [country: string]: number | null;
}

/** 比较序列（四国对齐） */
export interface ComparisonSeries {
  metricKey: MainlineMetric;
  metricName: string;
  metricNameEn: string;
  seriesCode: string;
  unit: string;
  source: string;
  sourceName: string;
  vintage: string;
  license: string;
  overlapStart: number;
  overlapEnd: number;
  points: ComparisonPoint[];
}

/** 时间范围过滤（只读，值为原值过滤） */
export interface TimeRange {
  startYear: number;
  endYear: number;
}

/** 十年预设 */
export const DECADE_PRESETS: { label: string; start: number; end: number }[] = [
  { label: "全部可用", start: 2000, end: 2023 },
  { label: "2000–2009", start: 2000, end: 2009 },
  { label: "2010–2019", start: 2010, end: 2019 },
  { label: "2014–2023", start: 2014, end: 2023 },
];

/** 导出元数据 */
export interface ExportMetadata {
  country?: string;
  metricKey: string;
  metricName: string;
  seriesCode: string;
  unit: string;
  source: string;
  vintage: string;
  license: string;
  selectedRange: TimeRange;
  missingYears: number[];
  breaks: { year: number; type: string; description: string }[];
  boundaryLabels: string[];
  exportTimestamp: string;
}
