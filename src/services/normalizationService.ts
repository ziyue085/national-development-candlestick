import type { IndicatorDefinition, IndicatorDirection } from "../models/indicator";
import { clamp } from "../utils/math";

export type NormMethod = "minMax" | "zScore" | "percentile" | "custom";

/**
 * 把单个原始值标准化为 0-100。
 * @param raw 原始值
 * @param present 当前标准化上下文中的全部有效原始值（同一国家历史序列，或同年跨国截面）
 * @param direction 指标方向
 * @param indicator 指标定义（nonlinear 需要 optimal/tolerance）
 * @param method 标准化方法
 *
 * 设计要点：
 * - positive：越高越好；negative：越低越好（自动翻转）；neutral：同 positive。
 * - nonlinear：围绕 optimal 的钟形绝对评分，不依赖上下文极值，避免把“离群”误判为优劣。
 * - 横向模式（percentile/zScore）用于同年跨国比较，纵向模式（minMax）用于相对本国历史。
 */
export function normalizeValue(
  raw: number,
  present: number[],
  direction: IndicatorDirection,
  indicator: IndicatorDefinition,
  method: NormMethod
): number {
  if (direction === "nonlinear") {
    const opt = indicator.optimal ?? 50;
    const tol = indicator.tolerance ?? 20;
    if (tol <= 0) return 50;
    const z = (raw - opt) / tol;
    return clamp(100 * Math.exp(-z * z), 0, 100);
  }

  if (present.length === 0) return 50;
  const min = Math.min(...present);
  const max = Math.max(...present);
  const mean = present.reduce((s, v) => s + v, 0) / present.length;

  let score: number;
  if (method === "percentile") {
    const sorted = [...present].sort((a, b) => a - b);
    let rank = 0;
    for (const v of sorted) {
      if (v <= raw) rank++;
      else break;
    }
    score = (rank / present.length) * 100;
  } else if (method === "zScore") {
    const variance = present.reduce((s, v) => s + (v - mean) * (v - mean), 0) / present.length;
    const std = Math.sqrt(variance) || 1;
    const z = (raw - mean) / std;
    score = clamp(50 + z * 20, 0, 100);
  } else {
    // minMax
    if (max - min < 1e-9) return 50;
    score = clamp(((raw - min) / (max - min)) * 100, 0, 100);
  }

  if (direction === "negative") score = 100 - score;
  return clamp(score, 0, 100);
}
