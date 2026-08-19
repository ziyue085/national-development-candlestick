import type { DatasetMode } from "../store";
import type { ScoreScopeLabel } from "../models/analysis";

/**
 * 统一综合得分显示名称（Phase 8.10.2B）。
 *
 * 规则：
 * - mock 模式：仍使用「模拟国家发展综合指数」（模拟阶段概念完整）。
 * - fixturePilot / realPilot：
 *   当前 Pilot 的真实状态为 完整维度 0 / 部分维度 3 / 缺失维度 5，
 *   严禁使用「国家发展指数」「完整综合指数」「全球国家发展评分」等名称。
 *
 * scope 可选；不传时按模式默认文案回退。
 */
export function getCompositeScoreLabel(
  datasetMode: DatasetMode,
  scope?: ScoreScopeLabel
): string {
  if (datasetMode === "mock") {
    return "模拟国家发展综合指数";
  }
  if (datasetMode === "fixturePilot") {
    // 未来若维度数变化，scope 提供动态名称
    if (
      scope &&
      scope.completeDimensionCount === 0 &&
      scope.partialDimensionCount > 0
    ) {
      return `${scope.partialDimensionCount}维度不完整 Fixture Pilot 得分`;
    }
    return "三维度不完整 Fixture Pilot 得分";
  }
  if (datasetMode === "realPilot") {
    if (
      scope &&
      scope.completeDimensionCount === 0 &&
      scope.partialDimensionCount > 0
    ) {
      return `${scope.partialDimensionCount}维度不完整真实数据 Pilot 得分`;
    }
    return "三维度不完整真实数据 Pilot 得分";
  }
  return "综合指数";
}

/**
 * Pilot 模式下"综合指数"按钮/标签文案。
 * 与 getCompositeScoreLabel 不同，这是一个更短的内联标签（用于按钮等小空间）。
 */
export function getCompositeShortLabel(datasetMode: DatasetMode): string {
  if (datasetMode === "mock") return "综合指数";
  if (datasetMode === "fixturePilot") return "Fixture 得分";
  if (datasetMode === "realPilot") return "Pilot 得分";
  return "综合指数";
}
