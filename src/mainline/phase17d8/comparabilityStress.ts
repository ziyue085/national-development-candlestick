/**
 * Phase 17D.8 — 跨国可比性压力测试（Comparability Stress Test）。
 *
 * 相对 17D.7 的 comparabilityAudit：
 *  - 独立实现身份提取（逐国逐点），不复用同一段代码，避免"同一个 bug 自证通过"；
 *  - 判定域扩展为五档 verdict，区分"覆盖受限"与"语义警示"；
 *  - 提供确定性的敌意突变场景套件，验证门禁在数据漂移时**必然降级**。
 *
 * 只读：所有突变都在深拷贝副本上进行，绝不改动 realDataset.json。
 */

import realJson from "../../data/real/realDataset.json";
import {
  MAINLINE_METRICS,
  MAINLINE_METRIC_IDENTITY,
} from "../phase17d6/mainlineTypes";
import type { MainlineMetric } from "../phase17d6/mainlineTypes";
import { COMPARISON_COUNTRIES } from "../phase17d7/comparisonTypes";
import type { ComparisonCountry } from "../phase17d7/comparisonTypes";
import { getIndicatorContract } from "./indicatorSemanticContract";

// ── 局部数据形状声明（结构化类型，不依赖 17D.6 的私有 interface）──────────
export interface StressPoint {
  year: number;
  value: number | null;
  status?: string;
  sourceId?: string;
  vintage?: string;
}

export interface StressSourceMeta {
  unit?: string;
  sourceId?: string;
  seriesCode?: string;
  vintage?: string;
  sourceName?: string;
  license?: string;
}

export interface StressDataset {
  datasetMode?: string;
  vintage?: string;
  curated: Record<string, Record<string, Record<string, StressPoint>>>;
  sources: Record<string, StressSourceMeta>;
  breaks?: unknown;
}

const REAL_DATASET = realJson as unknown as StressDataset;

/** 最低有效观测数（与 17D.6 门槛一致） */
export const STRESS_MIN_OBSERVED = 15;
/** 最低重叠年份数（与 17D.7 门槛一致） */
export const STRESS_MIN_OVERLAP = 10;

/** 五档可比性判定（Phase 17D.8 冻结） */
export type ComparabilityVerdict =
  | "COMPARABLE_FOR_DESCRIPTIVE_VIEW"
  | "COMPARABLE_WITH_SEMANTIC_WARNING"
  | "COMPARABLE_WITH_COVERAGE_LIMITATION"
  | "PARTIALLY_COMPARABLE"
  | "NOT_COMPARABLE";

/** 严重度序（数值越大越严重，最终 verdict 取最大值） */
export const VERDICT_SEVERITY: Readonly<Record<ComparabilityVerdict, number>> = {
  COMPARABLE_FOR_DESCRIPTIVE_VIEW: 0,
  COMPARABLE_WITH_SEMANTIC_WARNING: 1,
  COMPARABLE_WITH_COVERAGE_LIMITATION: 2,
  PARTIALLY_COMPARABLE: 3,
  NOT_COMPARABLE: 4,
};

export type ComparabilityGateId =
  | "FROZEN_IDENTITY_SERIES_CODE"
  | "FROZEN_IDENTITY_UNIT"
  | "FROZEN_IDENTITY_SOURCE"
  | "PER_COUNTRY_SOURCE_UNIFORM"
  | "PER_COUNTRY_VINTAGE_UNIFORM"
  | "COUNTRY_PRESENCE"
  | "MIN_OBSERVED"
  | "MIN_OVERLAP"
  | "MISSING_IN_OVERLAP"
  | "SEMANTIC_ELIGIBILITY";

export interface ComparabilityGateResult {
  gate: ComparabilityGateId;
  passed: boolean;
  /** 未通过时该门禁施加的判定档位 */
  imposedVerdict: ComparabilityVerdict;
  detail: string;
}

export interface ComparabilityEvaluation {
  metricKey: MainlineMetric;
  verdict: ComparabilityVerdict;
  gates: ComparabilityGateResult[];
  failedGates: ComparabilityGateId[];
  reasons: string[];
  overlapStart: number | null;
  overlapEnd: number | null;
  overlapLen: number;
  countryObserved: Record<string, number>;
  countryMissingInOverlap: Record<string, number[]>;
  seriesCode: string;
  unit: string;
  sourceId: string;
  vintages: string[];
}

function sortedPoints(dataset: StressDataset, metric: string, country: string): StressPoint[] {
  const bucket = dataset.curated?.[metric]?.[country];
  if (!bucket) return [];
  return Object.values(bucket).sort((a, b) => a.year - b.year);
}

/**
 * 逐指标可比性评估（独立实现，确定性，只读）。
 */
export function evaluateComparability(
  metricKey: MainlineMetric,
  dataset: StressDataset = REAL_DATASET,
): ComparabilityEvaluation {
  const frozen = MAINLINE_METRIC_IDENTITY[metricKey];
  const contract = getIndicatorContract(metricKey);
  const meta = dataset.sources?.[metricKey] ?? {};
  const gates: ComparabilityGateResult[] = [];

  const push = (
    gate: ComparabilityGateId,
    passed: boolean,
    imposedVerdict: ComparabilityVerdict,
    detail: string,
  ) => {
    gates.push({ gate, passed, imposedVerdict, detail });
  };

  // ── 门禁 1-3：与冻结身份契约比对（漂移检测）──────────────────────────
  const seriesCode = meta.seriesCode ?? "MISSING";
  const unit = meta.unit ?? "MISSING";
  const sourceId = meta.sourceId ?? "MISSING";

  push(
    "FROZEN_IDENTITY_SERIES_CODE",
    seriesCode === frozen.seriesCode,
    "NOT_COMPARABLE",
    `dataset=${seriesCode} frozen=${frozen.seriesCode}`,
  );
  push(
    "FROZEN_IDENTITY_UNIT",
    unit === frozen.unit,
    "NOT_COMPARABLE",
    `dataset=${unit} frozen=${frozen.unit}`,
  );
  push(
    "FROZEN_IDENTITY_SOURCE",
    sourceId === frozen.sourceId,
    "NOT_COMPARABLE",
    `dataset=${sourceId} frozen=${frozen.sourceId}`,
  );

  // ── 逐国扫描 ─────────────────────────────────────────────────────────
  const countryObserved: Record<string, number> = {};
  const countryMissingInOverlap: Record<string, number[]> = {};
  const allMissing: Record<string, number[]> = {};
  const pointSourceIds = new Set<string>();
  const vintageSet = new Set<string>();
  const absentCountries: ComparisonCountry[] = [];

  let overlapStart = Number.NEGATIVE_INFINITY;
  let overlapEnd = Number.POSITIVE_INFINITY;

  for (const country of COMPARISON_COUNTRIES) {
    const points = sortedPoints(dataset, metricKey, country);
    if (points.length === 0) {
      absentCountries.push(country);
      countryObserved[country] = 0;
      allMissing[country] = [];
      continue;
    }
    const observed = points.filter(
      (p) => typeof p.value === "number" && Number.isFinite(p.value),
    );
    countryObserved[country] = observed.length;
    allMissing[country] = points.filter((p) => p.value === null).map((p) => p.year);

    for (const p of points) {
      if (p.sourceId) pointSourceIds.add(p.sourceId);
      if (p.vintage) vintageSet.add(p.vintage);
    }

    if (observed.length > 0) {
      overlapStart = Math.max(overlapStart, observed[0].year);
      overlapEnd = Math.min(overlapEnd, observed[observed.length - 1].year);
    }
  }

  push(
    "COUNTRY_PRESENCE",
    absentCountries.length === 0,
    "NOT_COMPARABLE",
    absentCountries.length === 0 ? "四国数据均存在" : `缺国家：${absentCountries.join("、")}`,
  );

  const uniformPointSource =
    pointSourceIds.size === 1 && [...pointSourceIds][0] === frozen.sourceId;
  push(
    "PER_COUNTRY_SOURCE_UNIFORM",
    uniformPointSource,
    "NOT_COMPARABLE",
    `观测点 sourceId=${[...pointSourceIds].sort().join(" / ") || "EMPTY"}`,
  );

  push(
    "PER_COUNTRY_VINTAGE_UNIFORM",
    vintageSet.size === 1,
    "PARTIALLY_COMPARABLE",
    `vintage=${[...vintageSet].sort().join(" / ") || "EMPTY"}`,
  );

  const hasOverlap =
    Number.isFinite(overlapStart) && Number.isFinite(overlapEnd) && overlapEnd >= overlapStart;
  const overlapLen = hasOverlap ? overlapEnd - overlapStart + 1 : 0;

  push(
    "MIN_OVERLAP",
    overlapLen >= STRESS_MIN_OVERLAP,
    "NOT_COMPARABLE",
    `overlap=${overlapLen} 年（门槛 ${STRESS_MIN_OVERLAP}）`,
  );

  const underObserved = COMPARISON_COUNTRIES.filter(
    (c) => (countryObserved[c] ?? 0) < STRESS_MIN_OBSERVED,
  );
  push(
    "MIN_OBSERVED",
    underObserved.length === 0,
    "PARTIALLY_COMPARABLE",
    underObserved.length === 0
      ? `四国观测均 ≥ ${STRESS_MIN_OBSERVED}`
      : underObserved.map((c) => `${c}=${countryObserved[c]}`).join("、"),
  );

  let missingInOverlapCount = 0;
  for (const country of COMPARISON_COUNTRIES) {
    const inOverlap = hasOverlap
      ? (allMissing[country] ?? []).filter((y) => y >= overlapStart && y <= overlapEnd)
      : [];
    countryMissingInOverlap[country] = inOverlap;
    missingInOverlapCount += inOverlap.length;
  }
  push(
    "MISSING_IN_OVERLAP",
    missingInOverlapCount === 0,
    "COMPARABLE_WITH_COVERAGE_LIMITATION",
    missingInOverlapCount === 0
      ? "重叠区间内无缺失"
      : `重叠区间内缺失 ${missingInOverlapCount} 点`,
  );

  // ── 门禁 10：语义资格 ─────────────────────────────────────────────────
  if (contract.comparisonEligible === "NOT_ELIGIBLE") {
    push("SEMANTIC_ELIGIBILITY", false, "NOT_COMPARABLE", "该指标语义上不进入跨国比较");
  } else if (contract.comparisonEligible === "ELIGIBLE_WITH_STRUCTURAL_CAVEAT") {
    push(
      "SEMANTIC_ELIGIBILITY",
      false,
      "COMPARABLE_WITH_SEMANTIC_WARNING",
      "结构构成量：跨国并列须附结构性口径警示",
    );
  } else {
    push("SEMANTIC_ELIGIBILITY", true, "COMPARABLE_FOR_DESCRIPTIVE_VIEW", "描述性可比");
  }

  // ── 汇总：取最严重档位 ────────────────────────────────────────────────
  let verdict: ComparabilityVerdict = "COMPARABLE_FOR_DESCRIPTIVE_VIEW";
  const reasons: string[] = [];
  const failedGates: ComparabilityGateId[] = [];

  for (const gate of gates) {
    if (gate.passed) continue;
    failedGates.push(gate.gate);
    reasons.push(`${gate.gate}: ${gate.detail}`);
    if (VERDICT_SEVERITY[gate.imposedVerdict] > VERDICT_SEVERITY[verdict]) {
      verdict = gate.imposedVerdict;
    }
  }

  return {
    metricKey,
    verdict,
    gates,
    failedGates,
    reasons,
    overlapStart: hasOverlap ? overlapStart : null,
    overlapEnd: hasOverlap ? overlapEnd : null,
    overlapLen,
    countryObserved,
    countryMissingInOverlap,
    seriesCode,
    unit,
    sourceId,
    vintages: [...vintageSet].sort(),
  };
}

/** 对全部指标评估（确定性顺序 = MAINLINE_METRICS 声明顺序） */
export function evaluateAllComparability(
  dataset: StressDataset = REAL_DATASET,
): ComparabilityEvaluation[] {
  return MAINLINE_METRICS.map((m) => evaluateComparability(m, dataset));
}

// ── 敌意突变场景套件 ───────────────────────────────────────────────────

export type StressScenarioId =
  | "BASELINE"
  | "SERIES_CODE_DRIFT"
  | "UNIT_DRIFT"
  | "SOURCE_DRIFT"
  | "POINT_SOURCE_DRIFT"
  | "VINTAGE_SPLIT"
  | "COVERAGE_SHORTFALL"
  | "OVERLAP_SHORTFALL"
  | "SINGLE_MISSING_IN_OVERLAP"
  | "COUNTRY_REMOVED";

export interface StressScenario {
  id: StressScenarioId;
  description: string;
  expectedVerdict: ComparabilityVerdict;
  mutate: (dataset: StressDataset, metric: MainlineMetric) => void;
}

function deepClone(dataset: StressDataset): StressDataset {
  return JSON.parse(JSON.stringify(dataset)) as StressDataset;
}

export const STRESS_SCENARIOS: readonly StressScenario[] = [
  {
    id: "BASELINE",
    description: "未突变的真实 curated 数据",
    expectedVerdict: "COMPARABLE_FOR_DESCRIPTIVE_VIEW",
    mutate: () => {},
  },
  {
    id: "SERIES_CODE_DRIFT",
    description: "series code 偏离冻结身份契约",
    expectedVerdict: "NOT_COMPARABLE",
    mutate: (d, m) => {
      d.sources[m].seriesCode = "XX.FAKE.CODE";
    },
  },
  {
    id: "UNIT_DRIFT",
    description: "单位从不变价改为现价（口径漂移）",
    expectedVerdict: "NOT_COMPARABLE",
    mutate: (d, m) => {
      d.sources[m].unit = "current US$";
    },
  },
  {
    id: "SOURCE_DRIFT",
    description: "来源机构被替换",
    expectedVerdict: "NOT_COMPARABLE",
    mutate: (d, m) => {
      d.sources[m].sourceId = "IMF_WEO";
    },
  },
  {
    id: "POINT_SOURCE_DRIFT",
    description: "单一国家的观测点来源与其他国家不一致",
    expectedVerdict: "NOT_COMPARABLE",
    mutate: (d, m) => {
      for (const key of Object.keys(d.curated[m].JPN)) {
        d.curated[m].JPN[key].sourceId = "OECD_STAT";
      }
    },
  },
  {
    id: "VINTAGE_SPLIT",
    description: "单一国家使用了不同 vintage 的数据版本",
    expectedVerdict: "PARTIALLY_COMPARABLE",
    mutate: (d, m) => {
      for (const key of Object.keys(d.curated[m].IND)) {
        d.curated[m].IND[key].vintage = "2025-01-01";
      }
    },
  },
  {
    id: "COVERAGE_SHORTFALL",
    description: "单一国家有效观测跌破最低门槛（中段置空）",
    expectedVerdict: "PARTIALLY_COMPARABLE",
    mutate: (d, m) => {
      for (const key of Object.keys(d.curated[m].JPN)) {
        const point = d.curated[m].JPN[key];
        if (point.year >= 2005 && point.year <= 2016) {
          point.value = null;
        }
      }
    },
  },
  {
    id: "OVERLAP_SHORTFALL",
    description: "单一国家序列被截断，重叠年份不足",
    expectedVerdict: "NOT_COMPARABLE",
    mutate: (d, m) => {
      for (const key of Object.keys(d.curated[m].IND)) {
        if (d.curated[m].IND[key].year > 2006) {
          delete d.curated[m].IND[key];
        }
      }
    },
  },
  {
    id: "SINGLE_MISSING_IN_OVERLAP",
    description: "重叠区间内出现单点缺失",
    expectedVerdict: "COMPARABLE_WITH_COVERAGE_LIMITATION",
    mutate: (d, m) => {
      for (const key of Object.keys(d.curated[m].CHN)) {
        if (d.curated[m].CHN[key].year === 2010) {
          d.curated[m].CHN[key].value = null;
        }
      }
    },
  },
  {
    id: "COUNTRY_REMOVED",
    description: "比较国家之一完全缺席",
    expectedVerdict: "NOT_COMPARABLE",
    mutate: (d, m) => {
      delete d.curated[m].USA;
    },
  },
];

export interface StressScenarioResult {
  scenarioId: StressScenarioId;
  description: string;
  metricKey: MainlineMetric;
  expectedVerdict: ComparabilityVerdict;
  actualVerdict: ComparabilityVerdict;
  passed: boolean;
  failedGates: ComparabilityGateId[];
}

/**
 * 运行全部突变场景（默认针对 gdpPerCapita：描述性可比、无结构性警示的干净基线）。
 * 每个场景都在独立深拷贝上执行，互不污染，原数据集不被修改。
 */
export function runComparabilityStressSuite(
  metricKey: MainlineMetric = "gdpPerCapita",
  dataset: StressDataset = REAL_DATASET,
): StressScenarioResult[] {
  return STRESS_SCENARIOS.map((scenario) => {
    const clone = deepClone(dataset);
    scenario.mutate(clone, metricKey);
    const evaluation = evaluateComparability(metricKey, clone);
    return {
      scenarioId: scenario.id,
      description: scenario.description,
      metricKey,
      expectedVerdict: scenario.expectedVerdict,
      actualVerdict: evaluation.verdict,
      passed: evaluation.verdict === scenario.expectedVerdict,
      failedGates: evaluation.failedGates,
    };
  });
}
