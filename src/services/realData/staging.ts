import type { RawObservation, IndicatorRegistryEntry } from "../../data/real/types";
import { COUNTRY_REGISTRY_MAP } from "../../data/real/countryRegistry";

export interface StageResult {
  staged: RawObservation[];
  warnings: string[];
}

/**
 * staging 层（raw → staged）：
 * - 国家代码映射到注册表（未知/聚合项告警，不进国家级评分）；
 * - 单位与各观测"自身指标"的注册表声明比对，不一致打 qualityFlag；
 * - observationStatus 已在 parse 阶段标记，这里仅校验；
 * - 不做插值、不做标准化、不做评分（这些在 curated 之后）。
 *
 * 注意：indicatorMap 按 indicatorId 查表，每条观测用"自己"的指标定义做单位校验，
 * 避免一次 fetch 返回多指标时被错误套用其它指标的单位（误报 unit_mismatch）。
 */
export function stageObservations(
  raw: RawObservation[],
  indicatorMap: Record<string, IndicatorRegistryEntry>
): StageResult {
  const warnings: string[] = [];
  const staged: RawObservation[] = [];

  for (const o of raw) {
    const reg = COUNTRY_REGISTRY_MAP[o.countryCode];
    if (!reg) {
      warnings.push(`未知国家代码 ${o.countryCode}（指标 ${o.indicatorId}），跳过`);
      continue;
    }
    if (["WLD", "OECD", "HIC", "MIC", "LMC"].includes(reg.internalCode)) {
      warnings.push(`聚合项 ${o.countryCode} 不是国家，跳过`); // 国家聚合项不得误当作国家
      continue;
    }
    const entry = indicatorMap[o.indicatorId];
    const qualityFlags = [...o.qualityFlags];
    if (entry && o.unit && entry.unit && o.unit !== entry.unit) {
      qualityFlags.push(`unit_mismatch:snapshot=${o.unit}|registry=${entry.unit}`);
    }
    staged.push({ ...o, qualityFlags });
  }

  return { staged, warnings };
}
