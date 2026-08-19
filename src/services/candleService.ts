import type {
  DevelopmentCandle,
  CandleTrend,
  VolumeDirection,
  DevelopmentRegime,
  ConfidenceLevel,
  VolumeBreakdown,
  RegimeEvidence,
} from "../models/candle";
import type { HistoricalEvent } from "../models/event";

/** Candle Builder 组件版本（canonical semver，Phase 8.10.6 冻结）。
 *  legacy: none — 首次版本化 */
export const CANDLE_BUILDER_VERSION = "1.0.0";
import type { CandlePeriod, ComparisonMode, SelectedMetric } from "../models/analysis";
import type { ScoreDB } from "./scoringService";
import { getYearScore } from "./scoringService";
import { DIMENSION_IDS } from "../config";
import { clamp, std, mean } from "../utils/math";
import { generateStageNote, generateRisks } from "../utils/analysisText";

const YEAR0 = 1950;

function metricValue(db: ScoreDB, code: string, year: number, metric: SelectedMetric): number | null {
  const s = getYearScore(db, code, year);
  if (!s || s.coverage === 0) return null;
  if (metric === "composite") return s.total;
  return s.dims[metric] ?? null;
}

function classifyTrend(open: number, close: number): CandleTrend {
  const d = close - open;
  if (d >= 8) return "strongExpansion";
  if (d >= 3) return "expansion";
  if (d <= -8) return "strongContraction";
  if (d <= -3) return "contraction";
  return "sideways";
}

/** 单个阶段规则候选 */
interface Candidate {
  regime: DevelopmentRegime;
  reasons: string[];
  evidence: RegimeEvidence;
}

function ev(
  matchedRules: string[],
  supportingMetrics: RegimeEvidence["supportingMetrics"],
  conflictingEvidence: string[],
  confidence: number
): RegimeEvidence {
  return { matchedRules, supportingMetrics, conflictingEvidence, confidence };
}

function dOf(openDims: Record<string, number | null>, closeDims: Record<string, number | null>, dim: string): number {
  return (closeDims[dim] ?? 0) - (openDims[dim] ?? 0);
}
function cOf(closeDims: Record<string, number | null>, dim: string): number {
  return closeDims[dim] ?? 0;
}

/** 多指标规则分类器：每个候选都携带来源证据与置信度，最终取最高置信；证据不足时由调用方置为 unclassified */
function classifyRegime(
  openDims: Record<string, number | null>,
  closeDims: Record<string, number | null>,
  contributions: DevelopmentCandle["contributions"],
  events: HistoricalEvent[]
): Candidate {
  const candidates: Candidate[] = [];

  const shocks = events.filter(
    (e) =>
      (e.type === "war" || e.type === "sanction" || e.type === "externalShock") &&
      (e.impact.direction === "negative" || e.impact.direction === "mixed")
  );
  if (shocks.length > 0 || (cOf(closeDims, "externalSecurity") < 42 && dOf(openDims, closeDims, "externalSecurity") < -2)) {
    const reasons = shocks.length
      ? `期间发生外部冲击事件：${shocks.map((e) => e.title).join("、")}。`
      : "外部安全维度明显下行。";
    candidates.push({
      regime: "externalShock",
      reasons: [reasons],
      evidence: ev(
        ["外部冲击/安全下行"],
        [{ metric: "外部安全(期末)", value: +cOf(closeDims, "externalSecurity").toFixed(1), threshold: 42 }],
        [],
        0.85
      ),
    });
  }

  if (cOf(closeDims, "governance") < 42 && dOf(openDims, closeDims, "governance") < -3) {
    candidates.push({
      regime: "institutionalCrisis",
      reasons: [`治理维度处于低位（${cOf(closeDims, "governance").toFixed(0)}）且持续下滑。`],
      evidence: ev(
        ["治理低位且下行"],
        [{ metric: "治理(期末)", value: +cOf(closeDims, "governance").toFixed(1), threshold: 42 }],
        [],
        0.8
      ),
    });
  }

  if (dOf(openDims, closeDims, "economy") > 3 && dOf(openDims, closeDims, "fiscalFinance") < -4) {
    candidates.push({
      regime: "debtDrivenGrowth",
      reasons: ["经济扩张但财政/债务维度走弱，增长对债务依赖上升。"],
      evidence: ev(
        ["经济↑ 且 财政↓"],
        [
          { metric: "经济Δ", value: +dOf(openDims, closeDims, "economy").toFixed(1), threshold: 3 },
          { metric: "财政Δ", value: +dOf(openDims, closeDims, "fiscalFinance").toFixed(1), threshold: -4 },
        ],
        [],
        0.7
      ),
    });
  }

  if (cOf(closeDims, "populationHumanCapital") < 45 && dOf(openDims, closeDims, "populationHumanCapital") < 0) {
    candidates.push({
      regime: "demographicPressure",
      reasons: [`人口与人力资本偏弱（${cOf(closeDims, "populationHumanCapital").toFixed(0)}）且持续承压。`],
      evidence: ev(
        ["人口资本低位且下行"],
        [{ metric: "人口资本(期末)", value: +cOf(closeDims, "populationHumanCapital").toFixed(1), threshold: 45 }],
        [],
        0.7
      ),
    });
  }

  if (dOf(openDims, closeDims, "populationHumanCapital") > 5 && cOf(closeDims, "populationHumanCapital") >= 55) {
    candidates.push({
      regime: "demographicDividend",
      reasons: ["人口与人力资本明显改善，处于人口红利区间。"],
      evidence: ev(
        ["人口资本明显↑ 且处于高位"],
        [{ metric: "人口资本Δ", value: +dOf(openDims, closeDims, "populationHumanCapital").toFixed(1), threshold: 5 }],
        [],
        0.75
      ),
    });
  }

  if (dOf(openDims, closeDims, "governance") > 6) {
    candidates.push({
      regime: "stateCapacityExpansion",
      reasons: [`治理维度显著提升（Δ${dOf(openDims, closeDims, "governance").toFixed(1)}），国家能力扩张。`],
      evidence: ev(
        ["治理明显↑"],
        [{ metric: "治理Δ", value: +dOf(openDims, closeDims, "governance").toFixed(1), threshold: 6 }],
        [],
        0.7
      ),
    });
  }
  if (dOf(openDims, closeDims, "governance") < -6) {
    candidates.push({
      regime: "stateCapacityDecline",
      reasons: [`治理维度显著下行（Δ${dOf(openDims, closeDims, "governance").toFixed(1)}），国家能力衰退。`],
      evidence: ev(
        ["治理明显↓"],
        [{ metric: "治理Δ", value: +dOf(openDims, closeDims, "governance").toFixed(1), threshold: -6 }],
        [],
        0.7
      ),
    });
  }

  const mixed =
    contributions.filter((c) => c.direction !== "neutral").length >= 4 &&
    contributions.some((c) => c.direction === "positive") &&
    contributions.some((c) => c.direction === "negative");
  const reformEvents = events.filter((e) => e.type === "economicReform" || e.type === "politicalReform");
  if (mixed || reformEvents.length > 0) {
    const reasons: string[] = [];
    if (reformEvents.length) reasons.push(`期间出现制度/经济改革：${reformEvents.map((e) => e.title).join("、")}。`);
    reasons.push("多维度正负贡献并存，结构发生显著变化。");
    candidates.push({
      regime: "structuralTransformation",
      reasons,
      evidence: ev(
        ["多维正负并存 / 改革事件"],
        [{ metric: "非中性贡献数", value: contributions.filter((c) => c.direction !== "neutral").length, threshold: 4 }],
        [],
        0.6
      ),
    });
  }

  if (dOf(openDims, closeDims, "economy") > 8 && dOf(openDims, closeDims, "technologyInnovation") > 3) {
    candidates.push({
      regime: "rapidIndustrialization",
      reasons: ["经济与科技同步快速上行，处于工业化/现代化高速期。"],
      evidence: ev(
        ["经济↑↑ 且 科技↑"],
        [
          { metric: "经济Δ", value: +dOf(openDims, closeDims, "economy").toFixed(1), threshold: 8 },
          { metric: "科技Δ", value: +dOf(openDims, closeDims, "technologyInnovation").toFixed(1), threshold: 3 },
        ],
        [],
        0.8
      ),
    });
  }

  if (dOf(openDims, closeDims, "economy") > 10) {
    candidates.push({
      regime: "highGrowth",
      reasons: ["综合增速高，处于高速增长阶段。"],
      evidence: ev(["经济Δ>10"], [{ metric: "经济Δ", value: +dOf(openDims, closeDims, "economy").toFixed(1), threshold: 10 }], [], 0.7),
    });
  }

  if (
    Math.abs(dOf(openDims, closeDims, "economy")) < 2 &&
    cOf(closeDims, "economy") < 50 &&
    std(contributions.map((c) => c.contribution)) < 3
  ) {
    candidates.push({
      regime: "longTermStagnation",
      reasons: ["各维度低位且变化微弱，呈现长期停滞。"],
      evidence: ev(["经济低位且微变"], [{ metric: "经济(期末)", value: +cOf(closeDims, "economy").toFixed(1), threshold: 50 }], [], 0.7),
    });
  }

  if ((openDims["economy"] ?? 50) < 45 && dOf(openDims, closeDims, "economy") > 2) {
    candidates.push({
      regime: "recovery",
      reasons: ["从低位修复，处于恢复期。"],
      evidence: ev(["经济低位回升"], [{ metric: "经济(期初)", value: +(openDims["economy"] ?? 50).toFixed(1), threshold: 45 }], [], 0.6),
    });
  }

  candidates.push({
    regime: "stableDevelopment",
    reasons: ["各维度小幅波动、整体均衡，处于稳态发展。"],
    evidence: ev([], [{ metric: "综合Δ", value: +(cOf(closeDims, "economy") - (openDims["economy"] ?? 50)).toFixed(1), threshold: 0 }], [], 0.5),
  });

  candidates.sort((a, b) => b.evidence.confidence - a.evidence.confidence);
  return candidates[0];
}

interface EventIntensity {
  externalShock: number;
  policy: number;
  institutional: number;
  industrial: number;
  social: number;
}

function eventIntensityByType(events: HistoricalEvent[]): EventIntensity {
  const sum = (pred: (e: HistoricalEvent) => boolean) =>
    events.filter(pred).reduce((s, e) => s + e.impact.magnitude, 0);
  return {
    externalShock: sum((e) => e.type === "war" || e.type === "sanction" || e.type === "externalShock"),
    policy: sum((e) => e.type === "economicReform"),
    institutional: sum((e) => e.type === "politicalReform" || e.type === "leadershipTransition"),
    industrial: sum((e) => e.type === "industrialization" || e.type === "technologyBreakthrough"),
    social: sum((e) => e.type === "socialCrisis" || e.type === "demographicShift" || e.type === "naturalDisaster"),
  };
}

function computeVolume(
  values: number[],
  events: HistoricalEvent[]
): { volume: number; direction: VolumeDirection; breakdown: VolumeBreakdown } {
  const swing = values.length ? Math.max(...values) - Math.min(...values) : 0;
  const econVol = std(values);
  const ei = eventIntensityByType(events);

  const economicVolatility = clamp(econVol * 5, 0, 100);
  const externalShockIntensity = clamp(ei.externalShock * 9, 0, 100);
  const policyChangeIntensity = clamp(ei.policy * 9, 0, 100);
  const institutionalChangeIntensity = clamp(ei.institutional * 9, 0, 100);
  const industrialTransformation = clamp(ei.industrial * 9, 0, 100);
  const socialMobilizationIntensity = clamp(ei.social * 9, 0, 100);

  const eventAggregate = clamp(
    externalShockIntensity + policyChangeIntensity + institutionalChangeIntensity + industrialTransformation + socialMobilizationIntensity,
    0,
    100
  );

  const vol = 0.3 * clamp(swing * 4, 0, 100) + 0.3 * economicVolatility + 0.4 * eventAggregate;
  const volume = clamp(vol, 0, 100);

  const evDestructive = events
    .filter((e) => e.impact.direction === "negative")
    .reduce((s, e) => s + e.impact.magnitude, 0);
  const evConstructive = events
    .filter((e) => e.impact.direction === "positive")
    .reduce((s, e) => s + e.impact.magnitude, 0);

  let direction: VolumeDirection = "mixed";
  if (evDestructive > evConstructive) direction = "destructive";
  else if (evConstructive > evDestructive) direction = "constructive";

  return {
    volume,
    direction,
    breakdown: {
      economicVolatility,
      policyChangeIntensity,
      institutionalChangeIntensity,
      externalShockIntensity,
      industrialTransformation,
      socialMobilizationIntensity,
    },
  };
}

export function buildCandles(params: {
  db: ScoreDB;
  code: string;
  period: CandlePeriod;
  startYear: number;
  endYear: number;
  metric: SelectedMetric;
  weights: Record<string, number>;
  events: HistoricalEvent[];
}): DevelopmentCandle[] {
  const { db, code, period, startYear, endYear, metric, weights, events } = params;
  const candles: DevelopmentCandle[] = [];

  for (let s = startYear; s <= endYear; s += period) {
    const e = Math.min(s + period - 1, endYear);
    if (e < s) continue;

    const windowYears: number[] = [];
    for (let y = s; y <= e; y++) windowYears.push(y);

    const metricVals: number[] = [];
    const validYears: number[] = [];
    for (const y of windowYears) {
      const v = metricValue(db, code, y, metric);
      if (v != null) {
        metricVals.push(v);
        validYears.push(y);
      }
    }
    if (metricVals.length === 0) continue;

    const validStart = validYears[0];
    const validEnd = validYears[validYears.length - 1];

    const open = metricValue(db, code, s, metric) ?? metricVals[0];
    const close = metricValue(db, code, e, metric) ?? metricVals[metricVals.length - 1];
    const high = Math.max(...metricVals);
    const low = Math.min(...metricVals);

    // 维度快照（综合，取窗口首尾年）
    const openScore = getYearScore(db, code, s);
    const closeScore = getYearScore(db, code, e);
    const openDims: Record<string, number | null> = {};
    const closeDims: Record<string, number | null> = {};
    for (const dim of DIMENSION_IDS) {
      openDims[dim] = openScore?.dims[dim] ?? null;
      closeDims[dim] = closeScore?.dims[dim] ?? null;
    }

    // 贡献分解：以首尾两端"均有有效数据"的维度为交集，按归一化权重计算，保证 sum≈Close-Open
    const presentDims = DIMENSION_IDS.filter((dim) => openDims[dim] != null && closeDims[dim] != null);
    const cw = presentDims.reduce((a, dim) => a + (weights[dim] ?? 0), 0);
    const contributions: DevelopmentCandle["contributions"] = [];
    if (cw > 0) {
      for (const dim of presentDims) {
        const w = (weights[dim] ?? 0) / cw;
        const contribution = w * (closeDims[dim]! - openDims[dim]!);
        contributions.push({
          dimension: dim,
          contribution,
          direction: contribution > 0.3 ? "positive" : contribution < -0.3 ? "negative" : "neutral",
        });
      }
    }
    contributions.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));

    const windowEvents = events.filter((ev) => ev.year >= s && ev.year <= e);
    const { volume, direction: volumeDirection, breakdown } = computeVolume(metricVals, windowEvents);

    const validCount = validYears.length;
    // 缺口判定：多年级窗口内仅 1 个有效年（数据缺口，情况 C）；
    // 单年窗口（如末尾不完整周期）的 1 个有效年是正常观测，不算缺口。
    const isGap = windowYears.length > 1 && validCount <= 1;
    const trend: CandleTrend = isGap ? "insufficient" : classifyTrend(open, close);

    // 阶段识别（数据缺口时强制 unclassified）
    let regime: DevelopmentRegime;
    let regimeReasons: string[];
    let regimeEvidence: RegimeEvidence;
    if (isGap) {
      regime = "unclassified";
      regimeReasons = ["有效数据年份不足（仅 1 个），无法可靠归类。"];
      regimeEvidence = { matchedRules: [], supportingMetrics: [], conflictingEvidence: ["有效数据年份不足"], confidence: 0 };
    } else {
      const r = classifyRegime(openDims, closeDims, contributions, windowEvents);
      regime = r.regime;
      regimeReasons = r.reasons;
      regimeEvidence = r.evidence;
    }

    // 覆盖率与置信度（取窗口内最保守）
    let covSum = 0;
    let estSum = 0;
    let confRank = 5;
    const rank: Record<string, number> = { high: 5, mediumHigh: 4, medium: 3, mediumLow: 2, low: 1 };
    for (const y of windowYears) {
      const sc = getYearScore(db, code, y);
      if (sc) {
        covSum += sc.coverage;
        estSum += sc.estimatedRatio;
        confRank = Math.min(confRank, rank[sc.confidence] ?? 3);
      }
    }
    const invRank: ConfidenceLevel[] = ["low", "mediumLow", "medium", "mediumHigh", "high"];
    let confidence = invRank[confRank - 1] ?? "medium";
    // 仅当存在数据缺口（多年级窗口有效年不足）时下调置信；单年完整窗口保留自身置信
    if (isGap) {
      const order: ConfidenceLevel[] = ["low", "mediumLow", "medium", "mediumHigh", "high"];
      const idx = Math.min(order.indexOf(confidence), order.indexOf("mediumLow"));
      confidence = order[idx];
    }
    const dataCoverage = windowYears.length ? covSum / windowYears.length : 0;
    const estimatedRatio = windowYears.length ? estSum / windowYears.length : 0;

    const candle: DevelopmentCandle = {
      id: `${code}-${s}-${e}`,
      countryCode: code,
      startYear: s,
      endYear: e,
      open: +open.toFixed(2),
      close: +close.toFixed(2),
      high: +high.toFixed(2),
      low: +low.toFixed(2),
      volume: +volume.toFixed(1),
      volumeDirection,
      volumeBreakdown: breakdown,
      trend,
      confidence,
      dataCoverage,
      estimatedRatio,
      validDataStartYear: validStart,
      validDataEndYear: validEnd,
      dimensionScores: closeDims as Record<string, number>,
      contributions,
      events: windowEvents,
      notes: [],
      regime,
      regimeReasons,
      regimeEvidence,
      stageNote: "",
      risks: [],
    };
    candle.stageNote = generateStageNote(candle);
    candle.risks = generateRisks(candle);
    candles.push(candle);
  }

  return candles;
}

/** 简单移动平均（n 个周期） */
export function computeMA(values: number[], n: number): (number | null)[] {
  return values.map((_, i) => {
    if (i - n + 1 < 0) return null;
    const slice = values.slice(i - n + 1, i + 1);
    return +mean(slice).toFixed(2);
  });
}
