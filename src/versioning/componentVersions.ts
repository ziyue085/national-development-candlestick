/**
 * Phase 8.10.6 — 组件版本聚合（只读汇总，非真源）
 *
 * 本文件纯 import + re-export，不定义版本值。
 * 唯一真源在各组件自身文件中。
 *
 * 用途：
 * - 集中查看全部组件版本
 * - pipeline / run log 一站式导入
 * - 版本矩阵文档的数据源
 *
 * 规则：
 * - 不得在此文件中硬编码版本字符串
 * - 新增组件版本必须先在该组件的文件中定义，再在此处 re-export
 */

// ── Registry 版本 ────────────────────────────────────────────────────

export { INDICATOR_REGISTRY_VERSION } from "../data/real/indicatorRegistry";
export { SOURCE_REGISTRY_VERSION } from "../data/real/sourceRegistry";
export { COUNTRY_REGISTRY_VERSION } from "../data/real/countryRegistry";

// ── Pipeline 组件版本 ─────────────────────────────────────────────────

export { PROVIDER_VERSION as worldBankProviderVersion } from "../services/realData/worldBankProvider";
export { PARSER_VERSION as parserVersion } from "../services/realData/worldBankProvider";
export { CURATOR_VERSION as curatorVersion } from "../services/realData/curation";
export { SCORING_VERSION as scoringVersion } from "../services/realData/realScoring";
export { CANDLE_BUILDER_VERSION as candleBuilderVersion } from "../services/candleService";

// ── Schema 版本 ───────────────────────────────────────────────────────

/** Run Log Schema 版本（canonical semver，Phase 8.10.6 冻结）。
 *  旧日志缺失此字段时显示 "legacyUnspecified"，不得自动映射为 "1.0.0"。 */
export const RUN_LOG_SCHEMA_VERSION = "1.0.0";
