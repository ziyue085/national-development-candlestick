/**
 * Phase 9B.2 — 跨源一致性审计：类型与 Schema（协议 1.0.0）。
 *
 * 范围严格限定：WDI NY.GDP.MKTP.KD.ZG ↔ IMF WEO NGDP_RPCH / gdpGrowth /
 * CHN·USA·JPN 主比较（2000–2023）/ IND 仅进覆盖·血缘·时间对齐·描述附录。
 *
 * 本文件只定义类型与 Schema；不执行正式 72 条比较、不生成合并值、不判定来源胜负。
 * 任何"制造单一真值"的逻辑都违规（见 §十三 禁止静默平均）。
 */

/** 可比等级：WDI↔WEO 必须保持 conditionallyComparable，不得升级为 fullyComparable。 */
export type ComparabilityLevel =
  | "conditionallyComparable"
  | "fullyComparable"
  | "notComparable";

/** 方向一致性枚举（不得只使用简单 boolean，除非同时保留原始符号状态）。 */
export type DirectionAgreement =
  | "samePositive"
  | "sameNegative"
  | "bothZero"
  | "signConflict"
  | "zeroVsPositive"
  | "zeroVsNegative"
  | "missing";

/** 探索性描述区间（互斥且完备），正式名称不得称"误差等级/质量等级/准确度评级/显著性水平/来源可信度"。 */
export type DescriptiveBand = "band1" | "band2" | "band3" | "band4";

/**
 * 上游重合 EXTENT（程度），与"是否重合的状态"和"置信度"三者分离。
 * 取代 Phase 9B.1 的 boolean sharedUpstreamOrigin（语义不足：无法区分程度 / 状态 / 置信度）。
 * `unknown` 表示程度未知——旧数据未建模，不得臆测为 none / full。
 */
export type SharedUpstreamOriginExtent =
  | "none"
  | "possible"
  | "probable"
  | "partial"
  | "full"
  | "unknown";

/**
 * 上游重合 STATUS（是否重合的判断）：
 *  - confirmed：已证实存在共享上游
 *  - probable：很可能（本协议选用）
 *  - possible：可能
 *  - unknown：未知
 *  - none：已证实不存在
 * 注意：Phase 9B.1 的 boolean=false 只能映射到 unknown / probable，绝不可映射为 none（confirmedNoOverlap）。
 */
export type SharedUpstreamOriginStatus =
  | "confirmed"
  | "probable"
  | "possible"
  | "unknown"
  | "none";

export type Confidence = "high" | "medium" | "low";

/**
 * 独立来源计数状态：
 *  - verifiedIndependent：已证实两来源独立（此时 independentSourceCount 可为具体数）
 *  - unverifiedDueToProbableSharedUpstreamOrigin：因 probable 共享上游而未验证（independentSourceCount=null）
 *  - unknown：未知
 */
export type IndependentSourceCountStatus =
  | "verifiedIndependent"
  | "unverifiedDueToProbableSharedUpstreamOrigin"
  | "unknown";

export type ExclusionReason =
  | "fiscalYearAlignment"
  | "coverageDifference"
  | "missingWdi"
  | "missingImf"
  | "missingBoth"
  | "other";

/** 允许的冲突类型；本轮不得自动给每条差异强行归因（证据不足写 unexplainedConflict）。 */
export type ConflictType =
  | "roundingDifference"
  | "revisionDifference"
  | "vintageDifference"
  | "definitionDifference"
  | "estimatedVsObserved"
  | "forecastVsObserved"
  | "fiscalYearAlignment"
  | "sourceLineageOverlap"
  | "coverageDifference"
  | "unexplainedConflict";

export type StatusClassification =
  | "historicalOrEstimateUnknown"
  | "actual"
  | "estimate"
  | "forecast"
  | "unavailableInCurrentResponse";

/** 单条比较纯函数输出（不含预注册元数据；元数据由协议提供）。 */
export interface ComparisonOutput {
  wdiPresent: boolean;
  imfPresent: boolean;
  comparisonEligible: boolean;
  exclusionReason: ExclusionReason | null;
  signedDifference: number | null;
  absoluteDifference: number | null;
  directionAgreement: DirectionAgreement;
  descriptiveBand: DescriptiveBand | null;
}

/**
 * 完整比较记录 Schema（§11）。本阶段仅定义类型；
 * 正式 72 条填充留待执行轮（Phase 9B.3 或显式授权轮），本轮禁止批量生成。
 */
export interface ComparisonRecord {
  schemaVersion: string;
  canonicalIndicatorId: string;
  country: string;
  yearLabel: string;

  wdiSourceId: string;
  wdiIndicatorCode: string;
  wdiValue: number | null;
  wdiUnit: string;
  wdiRawOrCuratedReference: string;
  wdiVintageOrRetrievalContext: string;

  imfSourceId: string;
  imfIndicatorCode: string;
  imfValue: number | null;
  imfUnit: string;
  imfEdition: string;
  imfPublicationDate: string;
  imfRawSha256: string;
  imfStagedReference: string;

  comparabilityLevel: ComparabilityLevel;
  timeBasisWdi: string;
  timeBasisImf: string;
  directSameLabelYearComparisonAllowed: boolean;

  wdiPresent: boolean;
  imfPresent: boolean;
  comparisonEligible: boolean;
  exclusionReason: ExclusionReason | null;

  signedDifference: number | null;
  absoluteDifference: number | null;
  directionAgreement: DirectionAgreement;
  descriptiveBand: DescriptiveBand | null;

  statusClassification: StatusClassification;
  statusEvidence: string;

  sourceCount: number;
  independentSourceCount: number | null;
  independentSourceCountStatus: IndependentSourceCountStatus;
  sharedUpstreamOriginStatus: SharedUpstreamOriginStatus;
  sharedUpstreamOriginConfidence: Confidence;
  sharedUpstreamOriginExtent: SharedUpstreamOriginExtent;

  conflictTypes: ConflictType[];

  protocolVersion: string;
  protocolHash: string;
  generatedAt: string;
}
