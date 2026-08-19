/**
 * Phase 17D.8 — 来源权威性 Provenance Manifest（只读、确定性）。
 *
 * 目标：让主线视图上的**每一个可见数据点**都能回溯到
 *   官方来源机构 → 指标系列代码 → 抓取请求 URL → 快照哈希 → vintage → 许可证。
 *
 * 确定性要求（RC 冻结前提）：
 *  - 不使用 Date.now() / 随机数 / 环境变量 / 绝对路径；
 *  - 所有时间戳都来自数据集自身字段（生成时已固化）；
 *  - 键顺序固定，数组顺序固定 → canonicalJson 可稳定 hash。
 */

import realJson from "../../data/real/realDataset.json";
import {
  MAINLINE_METRICS,
  MAINLINE_METRIC_IDENTITY,
  METRIC_TO_LAYER,
} from "../phase17d6/mainlineTypes";
import type { MainlineLayer, MainlineMetric } from "../phase17d6/mainlineTypes";
import { COMPARISON_COUNTRIES } from "../phase17d7/comparisonTypes";
import { getIndicatorContract } from "./indicatorSemanticContract";
import type { IndicatorRole } from "./indicatorSemanticContract";

export const PROVENANCE_MANIFEST_VERSION = "17d8.provenance.v1";

/** 认可的权威来源机构（白名单，冻结） */
export const AUTHORITATIVE_SOURCE_IDS = ["WORLD_BANK_WDI"] as const;

interface RawPoint {
  year: number;
  value: number | null;
  status?: string;
  sourceId?: string;
  vintage?: string;
}

interface RawSource {
  displayNameZh?: string;
  displayNameEn?: string;
  unit?: string;
  sourceId?: string;
  sourceName?: string;
  seriesCode?: string;
  vintage?: string;
  url?: string;
  license?: string;
  snapshotHash?: string;
  requestUrl?: string;
}

export interface ProvenanceDataset {
  datasetMode?: string;
  generatedAt?: string;
  vintage?: string;
  mode?: string;
  curated: Record<string, Record<string, Record<string, RawPoint>>>;
  sources: Record<string, RawSource>;
  run?: {
    runId?: string;
    command?: string;
    gitCommit?: string;
    indicatorRegistryVersion?: string;
    sourceRegistryVersion?: string;
    status?: string;
  };
}

const REAL_DATASET = realJson as unknown as ProvenanceDataset;

export interface ProvenanceCountryCoverage {
  countryCode: string;
  firstYear: number | null;
  lastYear: number | null;
  observedCount: number;
  missingYears: number[];
  pointSourceIds: string[];
  pointVintages: string[];
}

export interface ProvenanceIndicatorEntry {
  metricKey: MainlineMetric;
  layer: MainlineLayer;
  indicatorRole: IndicatorRole;
  displayNameZh: string;
  displayNameEn: string;
  seriesCode: string;
  unit: string;
  sourceId: string;
  sourceName: string;
  license: string;
  vintage: string;
  apiBaseUrl: string;
  requestUrl: string;
  snapshotHash: string;
  identityMatchesFrozenContract: boolean;
  countries: ProvenanceCountryCoverage[];
  totalObserved: number;
  totalMissing: number;
}

export interface ProvenanceManifest {
  manifestVersion: string;
  phase: string;
  datasetMode: string;
  datasetGeneratedAt: string;
  datasetVintage: string;
  runId: string;
  runCommand: string;
  indicatorRegistryVersion: string;
  sourceRegistryVersion: string;
  countries: string[];
  indicators: ProvenanceIndicatorEntry[];
  totals: {
    indicatorCount: number;
    countryCount: number;
    observedPoints: number;
    missingPoints: number;
    distinctSourceIds: string[];
    distinctLicenses: string[];
    distinctVintages: string[];
  };
}

function coverageFor(
  dataset: ProvenanceDataset,
  metricKey: string,
  countryCode: string,
): ProvenanceCountryCoverage {
  const bucket = dataset.curated?.[metricKey]?.[countryCode] ?? {};
  const points = Object.values(bucket).sort((a, b) => a.year - b.year);
  const observed = points.filter((p) => typeof p.value === "number" && Number.isFinite(p.value));
  const missingYears = points.filter((p) => p.value === null).map((p) => p.year).sort((a, b) => a - b);
  const sourceIds = [...new Set(points.map((p) => p.sourceId ?? "MISSING"))].sort();
  const vintages = [...new Set(points.map((p) => p.vintage ?? "MISSING"))].sort();

  return {
    countryCode,
    firstYear: observed.length > 0 ? observed[0].year : null,
    lastYear: observed.length > 0 ? observed[observed.length - 1].year : null,
    observedCount: observed.length,
    missingYears,
    pointSourceIds: sourceIds,
    pointVintages: vintages,
  };
}

/**
 * 构造 provenance manifest（确定性；同一数据集输入 → 同一输出字节）。
 */
export function buildProvenanceManifest(
  dataset: ProvenanceDataset = REAL_DATASET,
): ProvenanceManifest {
  const indicators: ProvenanceIndicatorEntry[] = MAINLINE_METRICS.map((metricKey) => {
    const meta = dataset.sources?.[metricKey] ?? {};
    const frozen = MAINLINE_METRIC_IDENTITY[metricKey];
    const contract = getIndicatorContract(metricKey);
    const countries = COMPARISON_COUNTRIES.map((c) => coverageFor(dataset, metricKey, c));

    return {
      metricKey,
      layer: METRIC_TO_LAYER[metricKey],
      indicatorRole: contract.indicatorRole,
      displayNameZh: meta.displayNameZh ?? "MISSING",
      displayNameEn: meta.displayNameEn ?? "MISSING",
      seriesCode: meta.seriesCode ?? "MISSING",
      unit: meta.unit ?? "MISSING",
      sourceId: meta.sourceId ?? "MISSING",
      sourceName: meta.sourceName ?? "MISSING",
      license: meta.license ?? "MISSING",
      vintage: meta.vintage ?? "MISSING",
      apiBaseUrl: meta.url ?? "MISSING",
      requestUrl: meta.requestUrl ?? "MISSING",
      snapshotHash: meta.snapshotHash ?? "MISSING",
      identityMatchesFrozenContract:
        meta.seriesCode === frozen.seriesCode &&
        meta.unit === frozen.unit &&
        meta.sourceId === frozen.sourceId,
      countries,
      totalObserved: countries.reduce((sum, c) => sum + c.observedCount, 0),
      totalMissing: countries.reduce((sum, c) => sum + c.missingYears.length, 0),
    };
  });

  return {
    manifestVersion: PROVENANCE_MANIFEST_VERSION,
    phase: "17D.8",
    datasetMode: dataset.datasetMode ?? "MISSING",
    datasetGeneratedAt: dataset.generatedAt ?? "MISSING",
    datasetVintage: dataset.vintage ?? "MISSING",
    runId: dataset.run?.runId ?? "MISSING",
    runCommand: dataset.run?.command ?? "MISSING",
    indicatorRegistryVersion: dataset.run?.indicatorRegistryVersion ?? "MISSING",
    sourceRegistryVersion: dataset.run?.sourceRegistryVersion ?? "MISSING",
    countries: [...COMPARISON_COUNTRIES],
    indicators,
    totals: {
      indicatorCount: indicators.length,
      countryCount: COMPARISON_COUNTRIES.length,
      observedPoints: indicators.reduce((s, i) => s + i.totalObserved, 0),
      missingPoints: indicators.reduce((s, i) => s + i.totalMissing, 0),
      distinctSourceIds: [...new Set(indicators.map((i) => i.sourceId))].sort(),
      distinctLicenses: [...new Set(indicators.map((i) => i.license))].sort(),
      distinctVintages: [...new Set(indicators.map((i) => i.vintage))].sort(),
    },
  };
}

// ── 权威性审计 ────────────────────────────────────────────────────────

export type ProvenanceVerdict = "AUTHORITATIVE" | "AUTHORITY_INCOMPLETE" | "AUTHORITY_FAILED";

export interface ProvenanceAudit {
  verdict: ProvenanceVerdict;
  issues: string[];
  warnings: string[];
}

/**
 * 本机绝对路径检测（禁止把本机路径写进可发布产物）。
 * 盘符必须出现在字符串开头或空白/引号/括号之后，避免把 "https://" 里的 "s:/" 误判。
 */
const ABSOLUTE_PATH_PATTERN = /(?:^|[\s"'(<])[A-Za-z]:[\\/]|(?:^|[\s"'(<])\/(?:home|Users|mnt|root)\//;

export function auditProvenanceAuthority(manifest: ProvenanceManifest): ProvenanceAudit {
  const issues: string[] = [];
  const warnings: string[] = [];

  if (manifest.datasetMode !== "realPilot") {
    issues.push(`datasetMode 非真实模式：${manifest.datasetMode}`);
  }

  for (const entry of manifest.indicators) {
    const tag = entry.metricKey;

    if (!(AUTHORITATIVE_SOURCE_IDS as readonly string[]).includes(entry.sourceId)) {
      issues.push(`${tag}: 来源机构不在权威白名单内（${entry.sourceId}）`);
    }
    if (!entry.identityMatchesFrozenContract) {
      issues.push(`${tag}: 身份三要素与冻结契约不一致`);
    }
    for (const [field, value] of Object.entries({
      seriesCode: entry.seriesCode,
      unit: entry.unit,
      sourceName: entry.sourceName,
      license: entry.license,
      vintage: entry.vintage,
      apiBaseUrl: entry.apiBaseUrl,
      requestUrl: entry.requestUrl,
      snapshotHash: entry.snapshotHash,
      displayNameZh: entry.displayNameZh,
      displayNameEn: entry.displayNameEn,
    })) {
      if (!value || value === "MISSING") {
        issues.push(`${tag}: provenance 字段缺失 ${field}`);
      }
    }
    if (entry.snapshotHash !== "MISSING" && !/^[0-9a-f]{64}$/.test(entry.snapshotHash)) {
      issues.push(`${tag}: snapshotHash 非 sha256 十六进制格式`);
    }
    if (entry.apiBaseUrl !== "MISSING" && !entry.apiBaseUrl.startsWith("https://")) {
      issues.push(`${tag}: apiBaseUrl 非 https`);
    }
    if (ABSOLUTE_PATH_PATTERN.test(entry.requestUrl) || ABSOLUTE_PATH_PATTERN.test(entry.apiBaseUrl)) {
      issues.push(`${tag}: provenance 含本机绝对路径`);
    }

    for (const country of entry.countries) {
      if (country.observedCount === 0) {
        issues.push(`${tag}/${country.countryCode}: 无有效观测`);
      }
      const badSources = country.pointSourceIds.filter(
        (s) => !(AUTHORITATIVE_SOURCE_IDS as readonly string[]).includes(s),
      );
      if (badSources.length > 0) {
        issues.push(`${tag}/${country.countryCode}: 观测点来源越权 ${badSources.join("、")}`);
      }
      if (country.pointVintages.length !== 1) {
        issues.push(
          `${tag}/${country.countryCode}: 观测点 vintage 不唯一（${country.pointVintages.join("、")}）`,
        );
      }
      if (country.missingYears.length > 0) {
        warnings.push(
          `${tag}/${country.countryCode}: 缺失年份 ${country.missingYears.join("、")}（保 gap，不插值）`,
        );
      }
    }
  }

  if (manifest.totals.distinctSourceIds.length !== 1) {
    issues.push(`来源机构不唯一：${manifest.totals.distinctSourceIds.join("、")}`);
  }
  if (manifest.totals.distinctLicenses.length !== 1) {
    issues.push(`许可证不唯一：${manifest.totals.distinctLicenses.join("、")}`);
  }
  if (manifest.totals.distinctVintages.length !== 1) {
    warnings.push(`vintage 存在多个版本：${manifest.totals.distinctVintages.join("、")}`);
  }

  let verdict: ProvenanceVerdict = "AUTHORITATIVE";
  if (issues.length > 0) {
    verdict = issues.some((i) => i.includes("来源机构") || i.includes("身份三要素"))
      ? "AUTHORITY_FAILED"
      : "AUTHORITY_INCOMPLETE";
  }

  return { verdict, issues, warnings };
}

// ── 规范化序列化（供跨实现 hash 交叉验证）──────────────────────────────

/**
 * 规范化 JSON：对象键按 Unicode 码位升序，数组保持原序，无空白。
 * Node 与 Python 两侧必须产出**逐字节相同**的字符串。
 */
export function canonicalJson(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error(`CANONICAL_JSON_NON_FINITE_NUMBER: ${String(value)}`);
    }
    return JSON.stringify(value);
  }
  if (typeof value === "string" || typeof value === "boolean") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalJson(v)).join(",")}]`;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  throw new Error(`CANONICAL_JSON_UNSUPPORTED_TYPE: ${typeof value}`);
}
