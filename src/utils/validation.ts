import type { AnalysisConfig } from "../models/analysis";
import { DIMENSION_IDS, DEFAULT_WEIGHTS } from "../config";

/** 把任意权重对象归一化为和为 1（若全 0 或缺失则回退默认） */
export function normalizeWeights(raw: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  let total = 0;
  for (const id of DIMENSION_IDS) {
    const w = Number(raw[id]);
    out[id] = Number.isFinite(w) && w > 0 ? w : 0;
    total += out[id];
  }
  if (total <= 0) {
    return { ...DEFAULT_WEIGHTS };
  }
  for (const id of DIMENSION_IDS) out[id] = out[id] / total;
  return out;
}

/** 校验并修正分析配置中的非法字段 */
export function sanitizeConfig(cfg: AnalysisConfig): AnalysisConfig {
  const startYear = Math.min(cfg.startYear, cfg.endYear);
  const endYear = Math.max(cfg.startYear, cfg.endYear);
  const countryCodes = cfg.countryCodes.filter(Boolean).slice(0, 4);
  return {
    ...cfg,
    startYear,
    endYear,
    countryCodes: countryCodes.length ? countryCodes : cfg.countryCodes,
    weights: normalizeWeights(cfg.weights),
    candlePeriod: ([1, 5, 10].includes(cfg.candlePeriod) ? cfg.candlePeriod : 5) as 1 | 5 | 10,
  };
}

/** 权重总和（归一化前，用于 UI 显示比例） */
export function weightSum(raw: Record<string, number>): number {
  return DIMENSION_IDS.reduce((s, id) => s + (Number(raw[id]) || 0), 0);
}
