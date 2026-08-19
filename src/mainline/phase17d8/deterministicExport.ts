/**
 * Phase 17D.8 — 确定性导出（CSV / JSON）与内容指纹。
 *
 * 核心保证：
 *  1. **相同视图状态 → 相同 contentDigest**。digest 只覆盖
 *     schema / identity / range / rows / warnings；`exportedAt` **不参与** digest，
 *     因此"同一张图在不同时刻导出"必须得到相同指纹。
 *  2. CSV 防公式注入：`= + - @` 及制表符/回车开头的**非数值**单元格加 `'` 前缀。
 *     合法负数（例如 -2.2 的负增长率）**不加前缀、不改写**。
 *  3. 缺失保空、负值零值原样保留、行按年份升序、列序固定。
 *  4. 无绝对路径、无 token、无排名/评分/合成字段。
 *
 * 指纹算法：canonical JSON + FNV-1a 64 位（纯函数，浏览器与 Node 行为一致，
 * Python 可独立复算）。数据集本身的密码学完整性由 provenance snapshotHash 承担。
 */

import type { MainlineSeries } from "../phase17d6/mainlineTypes";
import type { MainlineMetric } from "../phase17d6/mainlineTypes";
import { canonicalJson } from "./provenanceManifest";
import { buildMandatoryWarnings, getIndicatorContract } from "./indicatorSemanticContract";

export const EXPORT_SCHEMA_VERSION = "17d8.export.v1";
export const DIGEST_ALGORITHM = "fnv1a64-canonicaljson";

/** 固定国家列序（非排序语义） */
export const EXPORT_COUNTRY_ORDER = ["CHN", "USA", "JPN", "IND"] as const;

export interface ExportRange {
  startYear: number;
  endYear: number;
}

export interface ExportIdentity {
  metricKey: MainlineMetric;
  metricName: string;
  metricNameEn: string;
  seriesCode: string;
  unit: string;
  sourceId: string;
  sourceName: string;
  vintage: string;
  license: string;
  layer: string;
  indicatorRole: string;
  directionality: string;
}

export interface ExportRow {
  year: number;
  /** 单国导出：单值；比较导出：按 EXPORT_COUNTRY_ORDER 排列的值数组 */
  values: (number | null)[];
  statuses: string[];
}

export interface ExportPayload {
  schemaVersion: string;
  exportKind: "SINGLE_COUNTRY" | "CROSS_COUNTRY";
  columns: string[];
  identity: ExportIdentity;
  range: ExportRange;
  rows: ExportRow[];
  warnings: string[];
}

export interface ExportEnvelope extends ExportPayload {
  contentDigest: string;
  digestAlgorithm: string;
  /** 导出时刻；**不参与** contentDigest */
  exportedAt: string;
}

// ── FNV-1a 64 位（纯 BigInt 实现，跨平台确定性）────────────────────────

const FNV64_OFFSET = 0xcbf29ce484222325n;
const FNV64_PRIME = 0x100000001b3n;
const MASK64 = 0xffffffffffffffffn;

/** 对 UTF-8 字节做 FNV-1a 64，输出 16 位小写十六进制 */
export function fnv1a64Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let hash = FNV64_OFFSET;
  for (const byte of bytes) {
    hash ^= BigInt(byte);
    hash = (hash * FNV64_PRIME) & MASK64;
  }
  return hash.toString(16).padStart(16, "0");
}

/** 计算内容指纹（exportedAt 被显式排除） */
export function computeContentDigest(payload: ExportPayload): string {
  return fnv1a64Hex(canonicalJson(payload));
}

// ── payload 构造 ──────────────────────────────────────────────────────

function identityOf(series: MainlineSeries): ExportIdentity {
  const contract = getIndicatorContract(series.metricKey);
  return {
    metricKey: series.metricKey,
    metricName: series.metricName,
    metricNameEn: series.metricNameEn,
    seriesCode: series.seriesCode,
    unit: series.unit,
    sourceId: series.source,
    sourceName: series.sourceName,
    vintage: series.vintage,
    license: series.license,
    layer: series.layer,
    indicatorRole: contract.indicatorRole,
    directionality: series.directionality,
  };
}

/** 单国导出 payload（确定性；不含时间戳） */
export function buildSingleCountryPayload(
  series: MainlineSeries,
  range: ExportRange,
): ExportPayload {
  const rows: ExportRow[] = series.points
    .filter((p) => p.year >= range.startYear && p.year <= range.endYear)
    .sort((a, b) => a.year - b.year)
    .map((p) => ({
      year: p.year,
      values: [p.value],
      statuses: [p.value === null ? "missing" : p.status],
    }));

  const missingInRange = rows.filter((r) => r.values[0] === null).map((r) => r.year);
  const warnings = [
    ...buildMandatoryWarnings(series.metricKey),
    ...(missingInRange.length > 0
      ? [`所选区间内缺失年份：${missingInRange.join("、")}（保留空缺，未插值）`]
      : []),
    ...series.warnings,
  ];

  return {
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportKind: "SINGLE_COUNTRY",
    columns: ["year", series.countryCode],
    identity: identityOf(series),
    range: { startYear: range.startYear, endYear: range.endYear },
    rows,
    warnings,
  };
}

/** 打包为可落盘信封（唯一的非确定性字段是 exportedAt） */
export function sealExport(payload: ExportPayload, exportedAt: string): ExportEnvelope {
  return {
    ...payload,
    contentDigest: computeContentDigest(payload),
    digestAlgorithm: DIGEST_ALGORITHM,
    exportedAt,
  };
}

// ── CSV 序列化（含公式注入防护）────────────────────────────────────────

/** 纯数值字面量（含负号、小数、科学计数）——这些**不做**注入转义 */
const NUMERIC_LITERAL = /^-?(?:\d+)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
/** 电子表格公式触发前缀 */
const FORMULA_TRIGGERS = ["=", "+", "-", "@", "\t", "\r"];

/**
 * 单元格转义：
 *  1. 合法数值（含负数）原样输出 —— 负增长率必须保持为负数；
 *  2. 其他以公式触发字符开头的内容加 `'` 前缀；
 *  3. 含逗号 / 引号 / 换行时用双引号包裹并转义内部引号。
 */
export function escapeCsvCell(raw: string | number | null): string {
  if (raw === null) return "";
  let cell = String(raw);

  const isNumeric = NUMERIC_LITERAL.test(cell);
  if (!isNumeric && cell.length > 0 && FORMULA_TRIGGERS.includes(cell[0])) {
    cell = `'${cell}`;
  }

  if (/[",\n\r]/.test(cell)) {
    cell = `"${cell.replace(/"/g, '""')}"`;
  }
  return cell;
}

/**
 * 序列化为 CSV。metadata 以 `#` 注释行给出。
 * `includeTimestamp=false` 时输出与 contentDigest 一一对应的**确定性字节**。
 */
export function serializeCsv(envelope: ExportEnvelope, includeTimestamp = true): string {
  const { identity, range } = envelope;
  const meta = [
    "# 国家发展真实主线 · 确定性导出",
    `# schemaVersion: ${envelope.schemaVersion}`,
    `# exportKind: ${envelope.exportKind}`,
    `# 指标: ${identity.metricName} (${identity.metricNameEn})`,
    `# 指标代码: ${identity.seriesCode}`,
    `# 单位: ${identity.unit}`,
    `# 指标角色: ${identity.indicatorRole}`,
    `# Layer: ${identity.layer}`,
    `# 来源: ${identity.sourceName} (${identity.sourceId})`,
    `# 数据版本: ${identity.vintage}`,
    `# 许可证: ${identity.license}`,
    `# 选择区间: ${range.startYear}-${range.endYear}`,
    `# contentDigest: ${envelope.contentDigest} (${envelope.digestAlgorithm})`,
    ...envelope.warnings.map((w) => `# 警示: ${w}`),
    ...(includeTimestamp ? [`# 导出时间: ${envelope.exportedAt}`] : []),
  ];

  const header = envelope.columns.map((c) => escapeCsvCell(c)).join(",");
  const body = envelope.rows.map((row) =>
    [escapeCsvCell(row.year), ...row.values.map((v) => escapeCsvCell(v))].join(","),
  );

  return [...meta, header, ...body].join("\n") + "\n";
}

/** 序列化为 JSON（规范化字节；includeTimestamp=false 时完全确定性） */
export function serializeJson(envelope: ExportEnvelope, includeTimestamp = true): string {
  const doc = includeTimestamp
    ? envelope
    : (() => {
        const { exportedAt: _omitted, ...rest } = envelope;
        return rest;
      })();
  return `${canonicalJson(doc)}\n`;
}

/** 便捷入口：单国导出 → 信封 */
export function exportSingleCountry(
  series: MainlineSeries,
  range: ExportRange,
  exportedAt: string,
): ExportEnvelope {
  return sealExport(buildSingleCountryPayload(series, range), exportedAt);
}
