import { INDICATORS } from "./indicators";
import {
  COUNTRY_PROFILES,
  DIM_DATA_START_BASE,
  COUNTRY_DATA_OFFSET,
  type TrajShape,
} from "./mockCountryProfiles";
import { COUNTRIES } from "./countries";
import { makeRng } from "../utils/prng";
import { clamp, interp, round } from "../utils/math";
import type { AnnualIndicatorValue } from "../models/analysis";

const YEARS: number[] = Array.from({ length: 2025 - 1950 + 1 }, (_, i) => 1950 + i);

/** 由 start/end/shape 生成 5 个锚点年份的隐含维度分（0-100） */
function buildAnchors(start: number, end: number, shape: TrajShape): { xs: number[]; ys: number[] } {
  const xs = [1950, 1975, 2000, 2015, 2025];
  const t = (y: number) => (y - 1950) / (2025 - 1950);
  const ys = xs.map((y) => {
    const x = t(y);
    let v: number;
    switch (shape) {
      case "rise":
      case "fall":
        v = start + (end - start) * x;
        break;
      case "n": {
        const peak = start + (end - start) * 0.92;
        v = x < 0.6 ? start + (peak - start) * (x / 0.6) : peak - (peak - end) * ((x - 0.6) / 0.4);
        break;
      }
      case "u": {
        const bottom = Math.min(start, end) - 12;
        v = start + (bottom - start) * Math.min(1, x / 0.55) + (end - bottom) * Math.max(0, (x - 0.55) / 0.45);
        break;
      }
      case "catchup":
        v = start + (end - start) * Math.pow(x, 1.8);
        break;
      case "plateau":
        v = start + (end - start) * Math.min(1, x * 1.3);
        break;
      case "volatile": {
        const trend = start + (end - start) * x;
        v = trend + 6 * Math.sin(x * Math.PI * 3);
        break;
      }
      default:
        v = start + (end - start) * x;
    }
    return clamp(v, 2, 98);
  });
  return { xs, ys };
}

/**
 * 计算某国每年的隐含维度分（latent，0-100）。
 * 这是"预设"轨迹，与评分器完全独立；用于重建误差统计，
 * 以说明演示数据不能验证指标体系对真实历史的解释能力。
 */
export function computeLatentDimensionScores(code: string): Record<number, Record<string, number>> {
  const profile = COUNTRY_PROFILES[code];
  if (!profile) return {};
  const anchors: Record<string, { xs: number[]; ys: number[] }> = {};
  for (const dim of Object.keys(profile.dims)) {
    const d = profile.dims[dim];
    anchors[dim] = buildAnchors(d.start, d.end, d.shape);
  }
  const out: Record<number, Record<string, number>> = {};
  for (const year of YEARS) {
    const scores: Record<string, number> = {};
    for (const dim of Object.keys(profile.dims)) {
      const a = anchors[dim];
      let v = interp(a.xs, a.ys, year);
      for (const s of profile.shocks) {
        if (s.dims.includes(dim)) {
          const d = Math.abs(year - s.year);
          if (d <= s.halfWidth) v -= s.magnitude * (1 - d / (s.halfWidth + 1));
        }
      }
      const rng = makeRng(`${code}-${dim}-${year}`);
      v += (rng() * 2 - 1) * profile.dims[dim].vol;
      scores[dim] = clamp(v, 2, 98);
    }
    out[year] = scores;
  }
  return out;
}

/** 生成单国全指标、全年度原始数据（确定性，刷新一致） */
function generateCountryAnnualData(code: string): AnnualIndicatorValue[] {
  const profile = COUNTRY_PROFILES[code];
  if (!profile) return [];
  const offset = COUNTRY_DATA_OFFSET[code] ?? 0;

  const dimScoreCache = computeLatentDimensionScores(code);

  const out: AnnualIndicatorValue[] = [];
  for (const ind of INDICATORS) {
    const dim = ind.dimension;
    const startYear = DIM_DATA_START_BASE[dim] + offset;
    const sim = ind.sim!;
    for (const year of YEARS) {
      const rng = makeRng(`${code}-${ind.id}-${year}`);
      if (year < startYear) {
        out.push({
          countryCode: code,
          year,
          indicatorId: ind.id,
          rawValue: null,
          normalizedValue: null,
          confidence: 0,
          source: ind.sourceName,
        });
        continue;
      }
      const score = dimScoreCache[year][dim];
      let raw: number;
      if (ind.direction === "nonlinear") {
        // 生成以 sim.center 为"维度分=50 时原始值"基准，与评分最优值 optimal 解耦
        raw = sim.center + sim.sensitivity * ((50 - score) / 50);
      } else if (ind.direction === "positive") {
        raw = sim.center + sim.sensitivity * (score - 50);
      } else {
        raw = sim.center - sim.sensitivity * (score - 50);
      }
      raw += (rng() * 2 - 1) * sim.noise;
      raw = clamp(raw, sim.min, sim.max);
      raw = round(raw, sim.decimals);

      const estimated = year < startYear + 4;
      const gapRng = makeRng(`${code}-gap-${ind.id}-${year}`);
      const isGap = gapRng() < 0.012;

      out.push({
        countryCode: code,
        year,
        indicatorId: ind.id,
        rawValue: isGap ? null : raw,
        normalizedValue: null,
        confidence: isGap ? 0 : estimated ? 0.6 : 0.9,
        estimated: estimated && !isGap,
        source: ind.sourceName,
      });
    }
  }
  return out;
}

const cache = new Map<string, AnnualIndicatorValue[]>();

/** 获取（并缓存）某国模拟年度数据 */
export function getMockCountryData(code: string): AnnualIndicatorValue[] {
  if (!cache.has(code)) cache.set(code, generateCountryAnnualData(code));
  return cache.get(code)!;
}

/** 获取全部国家的模拟数据 */
export function getAllMockData(): AnnualIndicatorValue[] {
  const all: AnnualIndicatorValue[] = [];
  for (const c of COUNTRIES) all.push(...getMockCountryData(c.code));
  return all;
}
