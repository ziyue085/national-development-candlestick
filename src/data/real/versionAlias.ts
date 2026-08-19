/**
 * Phase 8.10.6 — Legacy → Canonical Version Alias Resolver
 *
 * 按 (component, rawValue) 解析 legacy 版本字符串为规范 semver。
 * 不按裸字符串做全局映射——同一个 "registry-v1" 在三个 Registry 上下文中
 * 各自解析为对应组件的 canonical 版本。
 *
 * 规则：
 * - 确定映射（5个）：基于源码常量的 legacy → canonical
 * - 未解析（pilot-1.0）：数据 artifact 标签，代码中无对应版本
 * - 缺失（undefined/missing）：旧产物中不存在该版本字段
 * - 未知 legacy：不在已知映射表中，返回 legacyUnspecified
 */

// ── Component identity ──────────────────────────────────────────────

export const COMPONENT_IDS = [
  "indicatorRegistry",
  "sourceRegistry",
  "countryRegistry",
  "worldBankProvider",
  "parser",
  "curator",
  "scoring",
  "candleBuilder",
] as const;

export type ComponentId = (typeof COMPONENT_IDS)[number];

// ── Resolution result ───────────────────────────────────────────────

export type ResolutionStatus =
  | "canonical"        // 输入已是规范 semver
  | "resolvedLegacy"   // 确定映射，从 legacy 解析
  | "unresolvedLegacy" // legacy 字符串存在但无法确定映射（如 pilot-1.0）
  | "missingLegacy";   // 字段不存在，旧产物从未记录

export interface VersionResolution {
  component: ComponentId;
  /** 原始值（legacy 或 canonical），missing 时为 undefined */
  raw?: string;
  /** 规范 semver 或 "legacyUnspecified" */
  canonical: string;
  status: ResolutionStatus;
}

// ── Legacy alias table (component, rawValue) → canonical ────────────

type LegacyAliasKey = `${ComponentId}:${string}`;

const LEGACY_ALIAS: Record<LegacyAliasKey, string> = {
  // 三个 Registry 共用 "registry-v1" 但按组件区分
  "indicatorRegistry:registry-v1": "1.0.0",
  "sourceRegistry:registry-v1":    "1.0.0",
  "countryRegistry:registry-v1":   "1.0.0",
  // Provider & Parser
  "worldBankProvider:wb-provider-1.0": "1.0.0",
  "parser:real-1.0":                   "1.0.0",
};

// ── Known unsolvable legacy strings ──────────────────────────────────

/** pilot-1.0：fixture 数据标签，非代码版本，无法映射 */
const UNRESOLVABLE: Set<LegacyAliasKey> = new Set([
  "parser:pilot-1.0",
]);

// ── Canonical semver pattern ─────────────────────────────────────────

const SEMVER_RE = /^\d+\.\d+\.\d+$/;

function isSemver(v: string): boolean {
  return SEMVER_RE.test(v);
}

// ── Resolver ─────────────────────────────────────────────────────────

/**
 * 解析组件版本。
 *
 * @param component 组件标识
 * @param rawValue 原始值（legacy or canonical or undefined）
 * @returns VersionResolution
 */
export function resolveVersion(
  component: ComponentId,
  rawValue?: string,
): VersionResolution {
  // missing
  if (rawValue === undefined || rawValue === null || rawValue === "") {
    return {
      component,
      raw: undefined,
      canonical: "legacyUnspecified",
      status: "missingLegacy",
    };
  }

  // already canonical semver
  if (isSemver(rawValue)) {
    return {
      component,
      raw: rawValue,
      canonical: rawValue,
      status: "canonical",
    };
  }

  // known unresolvable
  const key: LegacyAliasKey = `${component}:${rawValue}`;
  if (UNRESOLVABLE.has(key)) {
    return {
      component,
      raw: rawValue,
      canonical: "legacyUnspecified",
      status: "unresolvedLegacy",
    };
  }

  // legacy alias lookup
  const mapped = LEGACY_ALIAS[key];
  if (mapped) {
    return {
      component,
      raw: rawValue,
      canonical: mapped,
      status: "resolvedLegacy",
    };
  }

  // unknown legacy string
  return {
    component,
    raw: rawValue,
    canonical: "legacyUnspecified",
    status: "unresolvedLegacy",
  };
}

/**
 * 便捷方法：解析后只返回 canonical 值
 */
export function canonicalVersion(
  component: ComponentId,
  rawValue?: string,
): string {
  return resolveVersion(component, rawValue).canonical;
}
