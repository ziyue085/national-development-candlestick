import type {
  ScoreDB,
  CountryYearScore,
  IndicatorResult,
  NormalizationAudit,
} from "../scoringService";
import type { ComparisonMode } from "../../models/analysis";
import type { ConfidenceLevel } from "../../models/candle";
import { normalizeValue } from "../normalizationService";
import type { IndicatorRegistryEntry } from "../../data/real/types";
import { INDICATOR_REGISTRY, INDICATOR_REGISTRY_MAP } from "../../data/real/indicatorRegistry";
import { COUNTRY_REGISTRY_MAP } from "../../data/real/countryRegistry";
import { DIMENSION_IDS, DEFAULT_WEIGHTS } from "../../config";
import type { CuratedDataset } from "./curation";

/** Scoring 组件版本（canonical semver，Phase 8.10.6 冻结）。
 *  legacy: none — 首次版本化 */
export const SCORING_VERSION = "1.0.0";

/**
 * 真实数据评分核心（Phase 7）。
 *
 * ⚠️ 重要：本模块刻意镜像 scoringService.getScoreDB 的四种比较模式语义
 * （historicalSelf 纵向 / globalPeers 横截面 / regional·developmentPeers 回退），
 * 以复用 Phase 6 已冻结的标准化含义，不引入第二种定义。
 * 若后续 scoringService 的比较模式逻辑变更，必须同步此处（或重构为共享核心）。
 * 差异仅在于数据来源：mock 来自 getAllMockData，real 来自 CuratedDataset。
 */

function confidenceFromCoverage(coverage: number, estimatedRatio: number): ConfidenceLevel {
  const eff = coverage * (1 - 0.5 * estimatedRatio);
  if (eff >= 0.85) return "high";
  if (eff >= 0.7) return "mediumHigh";
  if (eff >= 0.5) return "medium";
  if (eff >= 0.3) return "mediumLow";
  return "low";
}

const ESTIMATED_STATUS = new Set(["modeledEstimate", "officialEstimate", "interpolated", "imputed"]);

function buildGeoIndex(): Record<string, { region?: string; developmentGroup?: string }> {
  const idx: Record<string, { region?: string; developmentGroup?: string }> = {};
  for (const c of Object.values(COUNTRY_REGISTRY_MAP)) {
    idx[c.internalCode] = { region: c.region, developmentGroup: c.developmentGroup };
  }
  return idx;
}

/**
 * 从 CuratedDataset 构建 ScoreDB（结构兼容 candleService.buildCandles）。
 * 与 scoringService.getScoreDB 保持同源语义。
 */
export function buildRealScoreDB(
  dataset: CuratedDataset,
  mode: ComparisonMode,
  weights: Record<string, number> = DEFAULT_WEIGHTS
): ScoreDB {
  const indicators = INDICATOR_REGISTRY;
  const geoIndex = buildGeoIndex();

  // 收集分布所需索引
  const histCountryIndicator: Record<string, Record<string, number[]>> = {};
  const yearCountryIndicator: Record<number, Record<string, Record<string, number>>> = {};

  for (const indId of Object.keys(dataset)) {
    const byCountry = dataset[indId];
    for (const code of Object.keys(byCountry)) {
      for (const yearStr of Object.keys(byCountry[code])) {
        const year = Number(yearStr);
        const pt = byCountry[code][year];
        if (pt.value == null) continue;
        (histCountryIndicator[code] ||= {})[indId] ||= [];
        histCountryIndicator[code][indId].push(pt.value);
        (yearCountryIndicator[year] ||= {})[indId] ||= {};
        yearCountryIndicator[year][indId][code] = pt.value;
      }
    }
  }

  function getReferenceDistribution(ctx: {
    mode: ComparisonMode;
    countryCode: string;
    year: number;
    indicatorId: string;
  }): { values: number[]; audit: NormalizationAudit } {
    const { mode: m, countryCode, year, indicatorId } = ctx;
    if (m === "historicalSelf") {
      const vals = histCountryIndicator[countryCode]?.[indicatorId] ?? [];
      return { values: vals, audit: { requestedMode: m, appliedMode: m, sampleSize: vals.length } };
    }
    const yearMap = yearCountryIndicator[year]?.[indicatorId] ?? {};
    const peers = Object.keys(yearMap);
    const allVals = peers.map((c) => yearMap[c]).filter((v): v is number => v != null);
    if (m === "globalPeers") {
      return { values: allVals, audit: { requestedMode: m, appliedMode: m, sampleSize: allVals.length } };
    }
    // Phase 8 真实 Pilot 专用：同年、四个试点国家横截面（最低样本 3）
    if (m === "pilotCrossSection") {
      const MIN_PILOT_CROSS_SECTION_SAMPLE = 3;
      if (allVals.length < MIN_PILOT_CROSS_SECTION_SAMPLE) {
        return {
          values: [],
          audit: {
            requestedMode: m,
            appliedMode: m,
            sampleSize: allVals.length,
            fallbackReason: `同年试点样本仅 ${allVals.length} 国(<${MIN_PILOT_CROSS_SECTION_SAMPLE})，该指标该年横截面得分标 null`,
          },
        };
      }
      return { values: allVals, audit: { requestedMode: m, appliedMode: m, sampleSize: allVals.length } };
    }
    const info = geoIndex[countryCode];
    if (m === "regionalPeers") {
      const region = info?.region;
      const same = peers.filter((c) => geoIndex[c]?.region === region);
      if (same.length < 2) {
        return {
          values: allVals,
          audit: {
            requestedMode: m,
            appliedMode: "globalPeers",
            sampleSize: allVals.length,
            fallbackReason: `区域样本仅 ${same.length} 国，回退到全球同年比较`,
          },
        };
      }
      const vals = same.map((c) => yearMap[c]).filter((v): v is number => v != null);
      return { values: vals, audit: { requestedMode: m, appliedMode: m, sampleSize: vals.length } };
    }
    // developmentPeers
    const grp = info?.developmentGroup;
    const same = peers.filter((c) => geoIndex[c]?.developmentGroup === grp);
    if (same.length < 2) {
      return {
        values: allVals,
        audit: {
          requestedMode: m,
          appliedMode: "globalPeers",
          sampleSize: allVals.length,
          fallbackReason: `同发展阶段样本仅 ${same.length} 国，回退到全球同年比较`,
        },
      };
    }
    const vals = same.map((c) => yearMap[c]).filter((v): v is number => v != null);
    return { values: vals, audit: { requestedMode: m, appliedMode: m, sampleSize: vals.length } };
  }

  // 与 scoringService.getYearScore 的 year-1950 索引约定保持一致：
  // byCountry[code] 必须是"按年份密集排列"的数组（索引 = year - 1950），
  // 缺失年份以 null 占位。这样 buildCandles / getYearScore 才能正确查表。
  const YEAR0 = 1950;
  const entriesByCountry: Record<string, Record<number, CountryYearScore>> = {};
  let maxYear = YEAR0;

  // 收集所有出现的 (国家, 年份) 点。每个点只构建一次评分，
  // 避免按指标重复 push 造成 byCountry[code] 出现重复年份（会污染后续 K 线聚合）。
  const points: Array<{ code: string; year: number }> = [];
  const seen = new Set<string>();
  for (const indId of Object.keys(dataset)) {
    const byCountryInner = dataset[indId];
    for (const code of Object.keys(byCountryInner)) {
      for (const yearStr of Object.keys(byCountryInner[code])) {
        const key = `${code}|${yearStr}`;
        if (!seen.has(key)) {
          seen.add(key);
          points.push({ code, year: Number(yearStr) });
        }
      }
    }
  }

  for (const { code, year } of points) {
    const indicatorsOut: Record<string, IndicatorResult> = {};
    let totalCount = 0;
    let presentCount = 0;
    let estimatedCount = 0;

    for (const ind of indicators) {
      totalCount++;
      // 关键：每个指标必须查自己的数据点 dataset[ind.id]，而非外层当前指标切片
      const pt = dataset[ind.id]?.[code]?.[year];
      const raw = pt?.value ?? null;
      if (raw == null) {
        indicatorsOut[ind.id] = {
          raw: null,
          normalized: null,
          confidence: 0,
          estimated: false,
          audit: { requestedMode: mode, appliedMode: mode, sampleSize: 0, fallbackReason: "无原始数据" } as NormalizationAudit,
        };
        continue;
      }
      presentCount++;
      const estimated = ESTIMATED_STATUS.has(pt.status);
      if (estimated) estimatedCount++;

      const ref = getReferenceDistribution({ mode, countryCode: code, year, indicatorId: ind.id });
      const method = mode === "historicalSelf" ? "minMax" : "percentile";
      const norm = normalizeValue(raw, ref.values, ind.direction, ind as any, method);
      indicatorsOut[ind.id] = {
        raw,
        normalized: norm,
        confidence: 100,
        estimated,
        audit: ref.audit,
      };
    }

    // 维度平均（维度内指标等权）
    const dims: Record<string, number | null> = {};
    for (const dim of DIMENSION_IDS) {
      const inds = indicators.filter((i) => i.dimension === dim);
      const vals = inds
        .map((i) => indicatorsOut[i.id]?.normalized)
        .filter((v): v is number => v != null);
      dims[dim] = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    }

    let cw = 0;
    let cs = 0;
    for (const dim of DIMENSION_IDS) {
      const ds = dims[dim];
      if (ds != null) {
        cw += weights[dim] ?? 0;
        cs += ds * (weights[dim] ?? 0);
      }
    }
    const total = cw > 0 ? cs / cw : 0;
    const coverage = totalCount ? presentCount / totalCount : 0;
    const estimatedRatio = totalCount ? estimatedCount / totalCount : 0;

    (entriesByCountry[code] ||= {})[year] = {
      year,
      total,
      dims,
      indicators: indicatorsOut,
      coverage,
      estimatedRatio,
      confidence: confidenceFromCoverage(coverage, estimatedRatio),
    };
    if (year > maxYear) maxYear = year;
  }

  // 生成与 getYearScore 兼容的密集数组：arr[year - 1950] = 当年评分（缺失年 = null）
  const byCountry: Record<string, CountryYearScore[]> = {};
  for (const code of Object.keys(entriesByCountry)) {
    const len = maxYear - YEAR0 + 1;
    const arr: (CountryYearScore | null)[] = new Array(len).fill(null);
    for (const [yr, entry] of Object.entries(entriesByCountry[code])) {
      arr[Number(yr) - YEAR0] = entry;
    }
    byCountry[code] = arr as CountryYearScore[];
  }

  return { mode, weights, byCountry };
}

export { INDICATOR_REGISTRY_MAP };
