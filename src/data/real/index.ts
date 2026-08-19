import type {
  IndicatorRegistryEntry,
  RegistryValidationResult,
} from "./types";
import { INDICATOR_REGISTRY } from "./indicatorRegistry";
import { SOURCE_REGISTRY, SOURCE_REGISTRY_MAP } from "./sourceRegistry";
import { COUNTRY_REGISTRY } from "./countryRegistry";

export * from "./types";
export { INDICATOR_REGISTRY, INDICATOR_REGISTRY_MAP, INDICATOR_REGISTRY_VERSION } from "./indicatorRegistry";
export { SOURCE_REGISTRY, SOURCE_REGISTRY_MAP, SOURCE_REGISTRY_VERSION } from "./sourceRegistry";
export {
  COUNTRY_REGISTRY,
  REAL_COUNTRIES,
  PHASE7_PILOT_COUNTRIES,
  COUNTRY_REGISTRY_MAP,
  COUNTRY_REGISTRY_VERSION,
} from "./countryRegistry";

const VALID_DIRECTIONS = ["positive", "negative", "neutral", "nonlinear"];

/**
 * 注册表整体校验。供 `npm run data:validate-registry` 与单元测试调用。
 * 校验项（对应 spec §25.1 Registry 测试）：
 *  - ID 唯一
 *  - 指标名称非空
 *  - 方向字段合法
 *  - approved 指标必须有 sourcePriority 且非空
 *  - approved 指标必须有 unit
 *  - approved 指标的 sourcePriority[0] 必须在 sourceRegistry 中存在
 *  - approved 指标的 sourcePriority[0] 必须在 sourceSeriesCodes 中有对应系列代码
 *  - nonlinear 指标必须有 nonlinearConfig（optimal/tolerance/shape 合法）
 *  - 数据源引用有效（sourcePriority 全部存在于 sourceRegistry）
 *  - 国家 internalCode 唯一
 */
export function validateRegistry(): RegistryValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const indIds = new Set<string>();
  let approvedIndicators = 0;

  for (const ind of INDICATOR_REGISTRY) {
    // ID 唯一
    if (indIds.has(ind.id)) errors.push(`指标 ID 重复: ${ind.id}`);
    indIds.add(ind.id);

    // 名称非空
    if (!ind.displayNameZh || !ind.displayNameEn)
      errors.push(`指标 ${ind.id} 名称缺失`);

    // 方向合法
    if (!VALID_DIRECTIONS.includes(ind.direction))
      errors.push(`指标 ${ind.id} 方向非法: ${ind.direction}`);

    // 单位（所有指标都应声明 unit）
    if (!ind.unit) errors.push(`指标 ${ind.id} 未声明 unit`);

    // nonlinear 必须有 config
    if (ind.direction === "nonlinear") {
      const nc = ind.nonlinearConfig;
      if (!nc) {
        errors.push(`指标 ${ind.id} 为 nonlinear 但缺少 nonlinearConfig`);
      } else {
        if (typeof nc.optimal !== "number") errors.push(`指标 ${ind.id} nonlinear.optimal 非数值`);
        if (typeof nc.tolerance !== "number" || nc.tolerance <= 0)
          errors.push(`指标 ${ind.id} nonlinear.tolerance 非法`);
        if (!["gaussian", "quadratic", "piecewise"].includes(nc.shape))
          errors.push(`指标 ${ind.id} nonlinear.shape 非法: ${nc.shape}`);
      }
    }

    if (ind.status === "approved") {
      approvedIndicators++;
      // approved 必须有 sourcePriority
      if (!ind.sourcePriority || ind.sourcePriority.length === 0)
        errors.push(`approved 指标 ${ind.id} 缺少 sourcePriority`);
      // approved 必须有 unit（上面已查，这里强调）
      if (!ind.unit) errors.push(`approved 指标 ${ind.id} 缺少 unit`);
      // sourcePriority 引用有效
      for (const s of ind.sourcePriority ?? []) {
        if (!SOURCE_REGISTRY_MAP[s])
          errors.push(`指标 ${ind.id} 引用了未注册数据源: ${s}`);
      }
      // 首选源的系列代码必须存在
      const first = ind.sourcePriority?.[0];
      if (first && ind.sourceSeriesCodes && !ind.sourceSeriesCodes[first])
        errors.push(`approved 指标 ${ind.id} 首选源 ${first} 缺少 sourceSeriesCode`);
    }
  }

  // 数据源 ID 唯一
  const srcIds = new Set<string>();
  for (const s of SOURCE_REGISTRY) {
    if (srcIds.has(s.id)) errors.push(`数据源 ID 重复: ${s.id}`);
    srcIds.add(s.id);
  }

  // 国家 internalCode 唯一
  const cIds = new Set<string>();
  for (const c of COUNTRY_REGISTRY) {
    if (cIds.has(c.internalCode)) errors.push(`国家 internalCode 重复: ${c.internalCode}`);
    cIds.add(c.internalCode);
  }

  // 软警告：candidate/deferred 指标若 sourceSeriesCodes 为空，提示dry-run不可用
  for (const ind of INDICATOR_REGISTRY) {
    if (ind.status !== "approved" && ind.sourceSeriesCodes && Object.keys(ind.sourceSeriesCodes).length === 0)
      warnings.push(`指标 ${ind.id} (${ind.status}) 暂无 sourceSeriesCode，dry-run 不可用`);
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    indicatorCount: INDICATOR_REGISTRY.length,
    sourceCount: SOURCE_REGISTRY.length,
    countryCount: COUNTRY_REGISTRY.length,
    approvedIndicators,
  };
}

/** 取 approved 指标（dry-run 可用） */
export function getApprovedIndicators(): IndicatorRegistryEntry[] {
  return INDICATOR_REGISTRY.filter((i) => i.status === "approved");
}
