/**
 * Phase 9B.2 — 单条跨源比较纯函数（协议 1.0.0）。
 *
 * 特性：无副作用、无 IO、无随机性；相同输入恒等输出，可复现、可审计。
 *
 * 禁止（§七/§十三）：
 *  - 使用普通相对百分比误差作为主指标（仅未来实验性附录，当前不实现）；
 *  - 静默平均、(WDI+IMF)/2、取均值/中位数覆盖原值；
 *  - 来源胜负判定、自动选源。
 *
 * 单位：signedDifference / absoluteDifference 均为百分点（percentage points）。
 */
import type {
  ComparisonOutput,
  DescriptiveBand,
  DirectionAgreement,
  ExclusionReason,
} from "./types";

/**
 * 零值技术容差：仅用于浮点机器误差，绝不改变经济含义。
 * 远小于真实小增长（如 0.01pp），因此不会将真实小增长误判为 0。
 */
export const ZERO_TECHNICAL_EPS = 1e-9;

/** descriptive band 边界（百分点，互斥且完备）。 */
export const BAND_BOUNDARIES = {
  band1UpperInclusive: 0.1,
  band2UpperInclusive: 0.5,
  band3UpperInclusive: 1.0,
} as const;

/**
 * 差异数值稳定精度（小数位）。
 * 百分比点差异，6 位远超数据源实际精度（WDI/WEO 通常 1–4 位小数），
 * 仅用于消除二进制浮点机器噪声（如 2.1 − 2.0 = 0.10000000000000009），
 * 不改变经济含义，也绝不等同于平均 / 合并 / 调和 / 来源调整。
 *
 * 与协议 numericStability 对齐：
 *  - operationOrder: computeRawSignedDifferenceAsImfMinusWdi → stabilizeSignedDifference
 *                     → computeAbsoluteDifferenceFromStabilizedSignedDifference → assignDescriptiveBand
 *  - roundingMode: roundHalfAwayFromZero（对称，半值远离零）
 *  - economicZeroRule: exactSourceValueZero（零依据 WDI/IMF 原始值，不依据稳定化后的 signedDifference）
 */
export const DIFFERENCE_DECIMALS = 6;

/**
 * 十进制稳定舍入（round half away from zero，对称）：
 *   r = sign(v) * round( |v| * 10**DIFFERENCE_DECIMALS ) / 10**DIFFERENCE_DECIMALS
 * 边界行为（DIFFERENCE_DECIMALS=6，f=1e6）：
 *   - 正半值  0.0000005  → |v|*f=0.5 → round=1 →  1e-6
 *   - 负半值 -0.0000005  → |v|*f=0.5 → round=1 → -1e-6
 *   -  0.10000000000000009 → 100000.00000000009 → round=100000 →  0.1
 *   - -0.10000000000000009 → 100000.00000000009 → round=100000 → -0.1
 *   - 极小正数 1e-7 → |v|*f=0.1 → round=0 → 0（<1e-6，纯噪声）
 *   - 极小负数 -1e-7 → 同上 → 0
 * 不依赖任何外部统计库；-0 归一化为 +0（避免 Object.is(-0,0) 误判）。
 */
function roundTo(v: number): number {
  const f = 10 ** DIFFERENCE_DECIMALS;
  const r = Math.sign(v) * Math.round(Math.abs(v) * f) / f;
  return r === 0 ? 0 : r; // 归一化 -0 为 +0
}

function isZero(v: number): boolean {
  return Math.abs(v) <= ZERO_TECHNICAL_EPS;
}

/** 按绝对差映射探索性描述区间（互斥且完备）。 */
export function descriptiveBandOf(absDiff: number): DescriptiveBand {
  if (absDiff <= BAND_BOUNDARIES.band1UpperInclusive) return "band1";
  if (absDiff <= BAND_BOUNDARIES.band2UpperInclusive) return "band2";
  if (absDiff <= BAND_BOUNDARIES.band3UpperInclusive) return "band3";
  return "band4";
}

/** 方向一致性判定（保留原始符号状态；零值用固定阈值，不引入事后容差）。 */
export function directionAgreementOf(wdi: number, imf: number): DirectionAgreement {
  const wZero = isZero(wdi);
  const iZero = isZero(imf);
  if (wZero && iZero) return "bothZero";
  if (wZero && imf > 0) return "zeroVsPositive";
  if (wZero && imf < 0) return "zeroVsNegative";
  if (iZero && wdi > 0) return "zeroVsPositive";
  if (iZero && wdi < 0) return "zeroVsNegative";
  if (wdi > 0 && imf > 0) return "samePositive";
  if (wdi < 0 && imf < 0) return "sameNegative";
  return "signConflict";
}

export interface CompareInput {
  country: string;
  yearLabel: string;
  wdiValue: number | null;
  imfValue: number | null;
  /** 直接同名年比较是否被允许（印度财政年=false）。 */
  directSameLabelYearComparisonAllowed: boolean;
  /** 当被排除时提供的正式原因（如 fiscalYearAlignment）。 */
  exclusionReason?: ExclusionReason;
}

/** 不可比较时的统一输出（无差异、directionAgreement=missing）。 */
function ineligible(
  wdiPresent: boolean,
  imfPresent: boolean,
  exclusionReason: ExclusionReason,
): ComparisonOutput {
  return {
    wdiPresent,
    imfPresent,
    comparisonEligible: false,
    exclusionReason,
    signedDifference: null,
    absoluteDifference: null,
    directionAgreement: "missing",
    descriptiveBand: null,
  };
}

/**
 * 单条比较：signedDifference = IMF − WDI（百分点）。
 * 任一来源缺失，或 directSameLabelYearComparisonAllowed=false（如印度财政年），
 * 均返回 comparisonEligible=false 且不生成任何差异，保持双值并存。
 */
export function compareOne(input: CompareInput): ComparisonOutput {
  const wdiPresent = input.wdiValue !== null && !Number.isNaN(input.wdiValue);
  const imfPresent = input.imfValue !== null && !Number.isNaN(input.imfValue);

  // 任一来源缺失 → 不可比较，禁止生成任何差异。
  if (!wdiPresent || !imfPresent) {
    const missing: ExclusionReason =
      !wdiPresent && !imfPresent
        ? "missingBoth"
        : !wdiPresent
          ? "missingWdi"
          : "missingImf";
    return ineligible(wdiPresent, imfPresent, missing);
  }

  // 直接同名年比较被禁止 → 不生成差异，保持双值并存。
  if (!input.directSameLabelYearComparisonAllowed) {
    return ineligible(wdiPresent, imfPresent, input.exclusionReason ?? "other");
  }

  const signedRaw = (input.imfValue as number) - (input.wdiValue as number);
  const signed = roundTo(signedRaw);
  const abs = Math.abs(signed);
  return {
    wdiPresent: true,
    imfPresent: true,
    comparisonEligible: true,
    exclusionReason: null,
    signedDifference: signed,
    absoluteDifference: abs,
    directionAgreement: directionAgreementOf(input.wdiValue as number, input.imfValue as number),
    descriptiveBand: descriptiveBandOf(abs),
  };
}
