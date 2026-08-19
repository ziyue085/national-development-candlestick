export type IndicatorDirection = "positive" | "negative" | "neutral" | "nonlinear";
export type NormalizationMethod = "minMax" | "zScore" | "percentile" | "custom";

/** 仅用于演示数据生成：由 0-100 维度分反推原始指标值（确定性，刷新一致） */
export interface SimConfig {
  /** 维度分=50 时对应的原始指标值（钟形/基准点） */
  center: number;
  /** 维度分每偏离 50 一单位，原始值变化幅度 */
  sensitivity: number;
  noise: number;
  min: number;
  max: number;
  decimals: number;
}

export interface IndicatorDefinition {
  id: string;
  name: string;
  dimension: string;
  unit: string;
  direction: IndicatorDirection;
  normalization: NormalizationMethod;
  /** 维度内相对权重（运行时按维度归一化） */
  defaultWeight: number;
  description: string;
  sourceName?: string;
  sourceUrl?: string;
  /** nonlinear 指标的最优值（如通胀最优 2%） */
  optimal?: number;
  /** nonlinear 指标的容忍带宽 */
  tolerance?: number;
  /** 模拟生成参数（真实数据接入后不使用） */
  sim?: SimConfig;
}
