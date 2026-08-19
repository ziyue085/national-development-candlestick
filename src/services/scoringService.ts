import type { AnnualIndicatorValue } from "../models/analysis";
import type { ConfidenceLevel } from "../models/candle";
import type { ComparisonMode } from "../models/analysis";
import { INDICATORS, INDICATORS_BY_DIMENSION } from "../data/indicators";
import { DIMENSION_IDS } from "../config";
import { COUNTRIES } from "../data/countries";
import { dataProvider } from "./dataService";
import { normalizeValue } from "./normalizationService";

/** 单次标准化的参考分布与回退记录，供详情面板展示与审计 */
export interface NormalizationAudit {
  requestedMode: ComparisonMode;
  appliedMode: ComparisonMode;
  sampleSize: number;
  fallbackReason?: string;
}

export interface IndicatorResult {
  raw: number | null;
  normalized: number | null;
  confidence: number;
  estimated: boolean;
  /** 本次标准化实际使用的参考分布与样本量（可能回退） */
  audit: NormalizationAudit;
}

export interface CountryYearScore {
  year: number;
  total: number;
  dims: Record<string, number | null>;
  indicators: Record<string, IndicatorResult>;
  coverage: number;
  estimatedRatio: number;
  confidence: ConfidenceLevel;
}

export interface ScoreDB {
  mode: ComparisonMode;
  weights: Record<string, number>;
  byCountry: Record<string, CountryYearScore[]>; // 按 year-1950 索引
}

function confidenceFromCoverage(coverage: number, estimatedRatio: number): ConfidenceLevel {
  if (coverage >= 0.9 && estimatedRatio < 0.1) return "high";
  if (coverage >= 0.8) return "mediumHigh";
  if (coverage >= 0.65) return "medium";
  if (coverage >= 0.5) return "mediumLow";
  return "low";
}

interface GeoInfo {
  region: string;
  developmentGroup: string;
}
type RawDB = Record<string, Record<number, Record<string, AnnualIndicatorValue>>>;

let rawDB: RawDB | null = null;
/** 每个国家 × 每个指标的全历史原始值序列（用于 historicalSelf 纵向参考） */
let histCountryIndicator: Record<string, Record<string, number[]>> | null = null;
/** 每（年 × 指标）各国家的原始值（用于同年横截面参考） */
let yearCountryIndicator: Record<number, Record<string, Record<string, number>>> | null = null;
let geoIndex: Record<string, GeoInfo> | null = null;

async function ensureRawDB(): Promise<void> {
  if (rawDB && histCountryIndicator && yearCountryIndicator && geoIndex) return;
  const rows = await dataProvider.getAnnualIndicatorData({
    countryCodes: COUNTRIES.map((c) => c.code),
    startYear: 1950,
    endYear: 2025,
  });
  rawDB = {};
  histCountryIndicator = {};
  yearCountryIndicator = {};
  geoIndex = {};
  for (const c of COUNTRIES) {
    geoIndex[c.code] = { region: c.region, developmentGroup: c.developmentGroup ?? "" };
  }
  for (const r of rows) {
    (rawDB[r.countryCode] ||= {});
    (rawDB[r.countryCode][r.year] ||= {});
    rawDB[r.countryCode][r.year][r.indicatorId] = r;

    if (r.rawValue != null) {
      (histCountryIndicator[r.countryCode] ||= {});
      (histCountryIndicator[r.countryCode][r.indicatorId] ||= []);
      histCountryIndicator[r.countryCode][r.indicatorId].push(r.rawValue);

      (yearCountryIndicator[r.year] ||= {});
      (yearCountryIndicator[r.year][r.indicatorId] ||= {});
      yearCountryIndicator[r.year][r.indicatorId][r.countryCode] = r.rawValue;
    }
  }
}

export interface NormalizationContext {
  mode: ComparisonMode;
  countryCode: string;
  year: number;
  indicatorId: string;
}

/**
 * 选择标准化参考分布。四种比较模式各自独立，不再共用同一全局分布：
 * - historicalSelf：同一国家、同一指标、全部可得年份（纵向 minMax）
 * - globalPeers：同一年、全部可用国家（横截面 percentile）
 * - regionalPeers：同一年、同一区域国家（样本 <2 时回退 globalPeers）
 * - developmentPeers：同一年、同一发展阶段国家（样本 <2 时回退 globalPeers）
 */
export function getReferenceDistribution(ctx: NormalizationContext): {
  values: number[];
  audit: NormalizationAudit;
} {
  const { mode, countryCode, year, indicatorId } = ctx;

  if (mode === "historicalSelf") {
    const vals = histCountryIndicator?.[countryCode]?.[indicatorId] ?? [];
    return {
      values: vals,
      audit: { requestedMode: mode, appliedMode: mode, sampleSize: vals.length },
    };
  }

  const yearMap = yearCountryIndicator?.[year]?.[indicatorId] ?? {};
  const peers = Object.keys(yearMap);
  const allVals = peers
    .map((c) => yearMap[c])
    .filter((v): v is number => v != null);

  if (mode === "globalPeers") {
    return {
      values: allVals,
      audit: { requestedMode: mode, appliedMode: mode, sampleSize: allVals.length },
    };
  }

  const info = geoIndex?.[countryCode];
  if (mode === "regionalPeers") {
    const region = info?.region;
    const same = peers.filter((c) => geoIndex?.[c]?.region === region);
    if (same.length < 2) {
      return {
        values: allVals,
        audit: {
          requestedMode: mode,
          appliedMode: "globalPeers",
          sampleSize: allVals.length,
          fallbackReason: `区域样本仅 ${same.length} 国，回退到全球同年比较`,
        },
      };
    }
    const vals = same.map((c) => yearMap[c]).filter((v): v is number => v != null);
    return { values: vals, audit: { requestedMode: mode, appliedMode: mode, sampleSize: vals.length } };
  }

  // developmentPeers
  const grp = info?.developmentGroup;
  const same = peers.filter((c) => geoIndex?.[c]?.developmentGroup === grp);
  if (same.length < 2) {
    return {
      values: allVals,
      audit: {
        requestedMode: mode,
        appliedMode: "globalPeers",
        sampleSize: allVals.length,
        fallbackReason: `同发展阶段样本仅 ${same.length} 国，回退到全球同年比较`,
      },
    };
  }
  const vals = same.map((c) => yearMap[c]).filter((v): v is number => v != null);
  return { values: vals, audit: { requestedMode: mode, appliedMode: mode, sampleSize: vals.length } };
}

const dbCache = new Map<string, ScoreDB>();

function cacheKey(mode: ComparisonMode, weights: Record<string, number>): string {
  const w = DIMENSION_IDS.map((d) => `${(weights[d] ?? 0).toFixed(4)}`).join(",");
  return `${mode}|${w}`;
}

export async function getScoreDB(
  mode: ComparisonMode,
  weights: Record<string, number>
): Promise<ScoreDB> {
  await ensureRawDB();
  const key = cacheKey(mode, weights);
  const cached = dbCache.get(key);
  if (cached) return cached;

  const byCountry: Record<string, CountryYearScore[]> = {};

  for (const code of Object.keys(rawDB!)) {
    const years = Object.keys(rawDB![code])
      .map(Number)
      .sort((a, b) => a - b);
    const arr: CountryYearScore[] = [];
    for (const year of years) {
      const indicators: Record<string, IndicatorResult> = {};
      let totalCount = 0;
      let presentCount = 0;
      let estimatedCount = 0;

      for (const ind of INDICATORS) {
        totalCount++;
        const val = rawDB![code][year][ind.id];
        const raw = val?.rawValue ?? null;
        if (raw == null) {
          indicators[ind.id] = {
            raw: null,
            normalized: null,
            confidence: 0,
            estimated: false,
            audit: { requestedMode: mode, appliedMode: mode, sampleSize: 0, fallbackReason: "无原始数据" },
          };
          continue;
        }
        presentCount++;
        const estimated = !!val.estimated;
        if (estimated) estimatedCount++;

        const ref = getReferenceDistribution({ mode, countryCode: code, year, indicatorId: ind.id });
        const method = mode === "historicalSelf" ? "minMax" : "percentile";
        const norm = normalizeValue(raw, ref.values, ind.direction, ind, method);
        indicators[ind.id] = {
          raw,
          normalized: norm,
          confidence: val.confidence,
          estimated,
          audit: ref.audit,
        };
      }

      const dims: Record<string, number | null> = {};
      for (const dim of DIMENSION_IDS) {
        const inds = INDICATORS_BY_DIMENSION[dim] ?? [];
        let wsum = 0;
        let ssum = 0;
        let any = false;
        for (const ind of inds) {
          const r = indicators[ind.id];
          if (r && r.normalized != null) {
            wsum += ind.defaultWeight;
            ssum += r.normalized * ind.defaultWeight;
            any = true;
          }
        }
        dims[dim] = any ? ssum / wsum : null;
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

      arr.push({
        year,
        total,
        dims,
        indicators,
        coverage,
        estimatedRatio,
        confidence: confidenceFromCoverage(coverage, estimatedRatio),
      });
    }
    byCountry[code] = arr;
  }

  const db: ScoreDB = { mode, weights, byCountry };
  dbCache.set(key, db);
  return db;
}

/** 根据年份取某国当年评分（year-1950 索引，越界返回 null） */
export function getYearScore(db: ScoreDB, code: string, year: number): CountryYearScore | null {
  const arr = db.byCountry[code];
  if (!arr) return null;
  const idx = year - 1950;
  return arr[idx] ?? null;
}
