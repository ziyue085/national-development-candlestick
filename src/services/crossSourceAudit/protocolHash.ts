/**
 * Phase 9B.2 — 机器可读协议 + canonical SHA-256（协议 1.0.0）。
 *
 * 协议 hash 覆盖所有预注册内容（剔除 protocolHash 与 generatedAt 两个不稳定字段）。
 * 任意协议字段变更必须提升 protocolVersion 且改变 hash（§十五）。
 *
 * 任意后续修改协议内容时：
 *   1. 改对应字段；
 *   2. 提升 protocolVersion（如 1.0.0 → 1.1.0 或 2.0.0）；
 *   3. 重新计算并写入新的 protocolHash；
 *   4. 同步更新协议 Markdown 中记录的完整 hash。
 */
import { createHash } from "node:crypto";
import type {
  ComparabilityLevel,
  ConflictType,
  Confidence,
  DescriptiveBand,
  DirectionAgreement,
  ExclusionReason,
  IndependentSourceCountStatus,
  SharedUpstreamOriginExtent,
  SharedUpstreamOriginStatus,
} from "./types";

export interface DescriptiveBandSpec {
  name: DescriptiveBand;
  /** band1 下界 = 0；其余为上一档上界（开区间）。 */
  lowerExclusive: number;
  /** 闭区间上界；band4 为开放区间，用 null 表示。 */
  upperInclusive: number | null;
  label: string;
}

/** 浮点数值稳定规则（§二/§三）：与 comparison.ts 的 roundTo 严格对应。 */
export interface NumericStability {
  differencePrecisionDecimals: number;
  operationOrder: string[];
  roundingMode: string;
  roundingAlgorithm: string;
  economicZeroRule: string;
  purpose: string;
  notes: string[];
}

export interface CrossSourceAuditProtocol {
  protocolVersion: string;
  /** 由其余字段计算；不进入 hash 输入。 */
  protocolHash: string;
  /** 生成时间；不稳定，不进入 hash 输入。 */
  generatedAt: string;

  indicatorPairing: {
    canonicalIndicatorId: string;
    wdiSourceId: string;
    wdiIndicatorCode: string;
    imfSourceId: string;
    imfIndicatorCode: string;
    unit: string;
    comparabilityLevel: ComparabilityLevel;
  };
  mainComparison: {
    countries: string[];
    yearStart: number;
    yearEnd: number;
    theoreticalPairCount: number;
  };
  indiaExclusion: {
    countries: string[];
    comparisonEligible: boolean;
    exclusionReason: ExclusionReason;
    allowedIn: string[];
  };
  differenceFormulas: {
    signedDifference: string;
    signedDifferenceUnit: string;
    absoluteDifference: string;
    absoluteDifferenceUnit: string;
    relativeErrorAllowed: boolean;
  };
  numericStability: NumericStability;
  directionAgreement: {
    enum: DirectionAgreement[];
    zeroThreshold: { value: number; technicalEps: number; note: string };
  };
  descriptiveBands: DescriptiveBandSpec[];
  missingnessRules: {
    requiredFlags: string[];
    comparisonEligibleCondition: string;
  };
  conflictTypes: ConflictType[];
  aggregationDefinitions: {
    byCountry: string[];
    pooled: string[];
    notes: string[];
  };
  prohibitions: string[];
  sourceIndependence: {
    sourceCount: number;
    independentSourceCount: number | null;
    independentSourceCountStatus: IndependentSourceCountStatus;
    sharedUpstreamOriginStatus: SharedUpstreamOriginStatus;
    sharedUpstreamOriginConfidence: Confidence;
    sharedUpstreamOriginExtent: SharedUpstreamOriginExtent;
    migrationNote?: string;
    notes: string[];
  };
  statusHandling: {
    derivationTypeRaw: string;
    statusClassification: string;
    forecastExcluded: boolean;
    withinLatestActualBoundary: string;
  };
}

/** 递归按 key 排序，保证 canonical 序列化与字段书写顺序无关。 */
function sortDeep(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (v !== null && typeof v === "object") {
    const obj = v as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(obj).sort()) out[k] = sortDeep(obj[k]);
    return out;
  }
  return v;
}

/** 剔除不稳定字段后的 canonical JSON 字符串。 */
export function canonicalProtocolString(protocol: CrossSourceAuditProtocol): string {
  const { protocolHash, generatedAt, ...rest } = protocol;
  return JSON.stringify(sortDeep(rest));
}

/** 计算协议 SHA-256（覆盖剔除 protocolHash/generatedAt 后的全部预注册内容）。 */
export function computeProtocolHash(protocol: CrossSourceAuditProtocol): string {
  return createHash("sha256").update(canonicalProtocolString(protocol)).digest("hex");
}
