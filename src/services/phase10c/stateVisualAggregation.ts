/**
 * Phase 10C — 联合动能状态的影子 K 线表达与敏感性验证（聚合与评估服务层）。
 *
 * 本轮只回答三个问题：
 *   1. A/B/C/D 如何进入国家发展 K 线的视觉表达，同时避免伪装成连续、等距、可加总的数值？
 *   2. 联合状态加入后，是否明显改善对 2008—2009、2020 及恢复阶段的理解？
 *   3. 联合状态更适合：A. 直接参与影子 K 线形态 / B. 作为 K 线背景色带或附属状态轨道 / C. 只保留在研究报告中？
 *
 * 核心边界（继承自 Phase 10B，本轮进一步收紧视觉表达）：
 *   - A/B/C/D 是类别型状态，不是连续经济量、不是正式评分、不是正式 Close。
 *   - shadowOrdinalCode 仅用于可视化映射（颜色 / 排序 / 时间带 / 标签），
 *     禁止用于：求平均、累计、趋势回归、评分、正式 K 线计算。
 *   - 本服务只做「非算术」聚合（状态计数、主导状态、包含标记、窗口内切换次数），
 *     绝不产出“对状态求平均 / 状态累计 / 状态趋势回归”之类的派生字段。
 */
import {
  STATE_ORDER,
  SHADOW_ORDINAL_CODE_BOUNDARY,
  type StateCode,
  type JointStateRecord,
} from "../phase10b/jointMomentum.js";

export const PHASE10C_SCHEMA_VERSION = "1.0.0";

/** 类别顺序，仅用于确定性的窗口切片与索引，不表示优劣排序。 */
export const STATE_CATEGORIES: StateCode[] = ["A", "B", "C", "D"];

export interface StateCounts {
  A: number;
  B: number;
  C: number;
  D: number;
}

export interface WindowAggregation {
  country: string;
  windowSize: number;
  windowIndex: number;
  windowStart: number;
  windowEnd: number;
  recordCount: number;
  stateCounts: StateCounts;
  /**
   * 出现次数最多的状态。若多个状态并列最多，返回 "mixed"。
   * 严禁使用 D>C>B>A 之类的优劣优先级覆盖并列判定（除非仅作为独立风险标记）。
   */
  dominantState: StateCode | "mixed";
  /** 最大状态组的占比 = maxCount / recordCount；dominantState 为 mixed 时为最大组的占比。 */
  dominantStateShare: number;
  /** 方向背离年份数 = B + C（GDP 与劳动生产率方向相反）。 */
  divergenceCount: number;
  /** 广义收缩年数 = D。 */
  broadContractionCount: number;
  /** 窗口内相邻年份 stateCode 不相等的次数。 */
  stateChangeCountWithinWindow: number;
  containsB: boolean;
  containsC: boolean;
  containsD: boolean;
}

export type PlanId = "A" | "B" | "C";
export type Rating = "high" | "medium" | "low";

export interface PlanCriterionScore {
  criterion: string;
  rating: Rating;
  reason: string;
}

export interface PlanEvaluation {
  plan: PlanId;
  planName: string;
  description: string;
  /** §九 的 10 个评价维度（misleadingRisk / implementationComplexity 越高表示越差）。 */
  criteria: PlanCriterionScore[];
  overall: Rating;
}

export interface RepresentationRecommendation {
  recommendedPrimaryRepresentation: string;
  recommendedSecondaryRepresentation: string;
  rejectedRepresentation: string;
  rejectedReason: string;
}

export interface MisleadingRiskCheck {
  risk: string;
  mitigatedBy: string;
  status: "mitigated" | "accepted";
}

export interface WindowComparison {
  key: string;
  label: string;
  perCountry: Array<{
    country: string;
    sequence: Array<{
      year: number;
      stateCode: StateCode;
      gdpGrowth: number;
      laborProductivityGrowth: number;
    }>;
    /** 状态层是否显著改善了对该窗口的理解（相对仅看正式 GDP 增长）。 */
    improvesUnderstanding: boolean;
    note: string;
  }>;
}

export interface FormalBoundary {
  currentRole: "experimentalShadowState";
  formalScoreEligible: false;
  formalCloseEligible: false;
  displayLayerEligible: true;
  note: string;
}

export interface VisualSensitivitySummary {
  schemaVersion: string;
  generatedAt: string;
  inputRecordCount: number;
  inputStateTotals: StateCounts;
  perCountryRecordCount: Record<string, number>;
  planEvaluations: PlanEvaluation[];
  recommendation: RepresentationRecommendation;
  misleadingRiskChecks: MisleadingRiskCheck[];
  windowComparisons: WindowComparison[];
  formalBoundary: FormalBoundary;
  shadowOrdinalCodeBoundary: typeof SHADOW_ORDINAL_CODE_BOUNDARY;
  conclusion: string;
}

// ---------------------------------------------------------------------------
// 纯聚合函数（非算术：只计数 / 主导 / 包含标记 / 切换次数）
// ---------------------------------------------------------------------------

export function countStates(records: JointStateRecord[]): StateCounts {
  const counts: StateCounts = { A: 0, B: 0, C: 0, D: 0 };
  for (const r of records) counts[r.stateCode] += 1;
  return counts;
}

/**
 * 主导状态：出现次数最多者。多个状态并列最多时返回 "mixed"。
 * 不使用任何优劣优先级覆盖并列（如 D>C>B>A），那会污染类别语义。
 */
export function dominantStateOfCounts(counts: StateCounts): StateCode | "mixed" {
  let maxCount = -1;
  let maxStates: StateCode[] = [];
  for (const code of STATE_ORDER) {
    const c = counts[code];
    if (c > maxCount) {
      maxCount = c;
      maxStates = [code];
    } else if (c === maxCount && c > 0) {
      maxStates.push(code);
    }
  }
  if (maxCount <= 0) return "mixed";
  if (maxStates.length > 1) return "mixed";
  return maxStates[0];
}

function stateChangeCountWithin(recordsSorted: JointStateRecord[]): number {
  let changes = 0;
  for (let i = 1; i < recordsSorted.length; i++) {
    if (recordsSorted[i].stateCode !== recordsSorted[i - 1].stateCode) changes += 1;
  }
  return changes;
}

/**
 * 对给定年份区间（已确保区间内记录按年升序）做非算术聚合。
 */
export function aggregateOneWindow(
  country: string,
  windowSize: number,
  windowIndex: number,
  windowStart: number,
  windowEnd: number,
  recordsInWindow: JointStateRecord[],
): WindowAggregation {
  const sorted = [...recordsInWindow].sort((a, b) => a.year - b.year);
  const counts = countStates(sorted);
  const dom = dominantStateOfCounts(counts);
  const recCount = sorted.length;
  const maxCount = Math.max(counts.A, counts.B, counts.C, counts.D);
  return {
    country,
    windowSize,
    windowIndex,
    windowStart,
    windowEnd,
    recordCount: recCount,
    stateCounts: counts,
    dominantState: dom,
    dominantStateShare: recCount > 0 ? maxCount / recCount : 0,
    divergenceCount: counts.B + counts.C,
    broadContractionCount: counts.D,
    stateChangeCountWithinWindow: stateChangeCountWithin(sorted),
    containsB: counts.B > 0,
    containsC: counts.C > 0,
    containsD: counts.D > 0,
  };
}

/**
 * 按 windowSize 生成不重叠年份窗口（从最小年份起，最后一段允许不足 windowSize）。
 * 例如年份 2001–2023：
 *   size=5 → [2001,2005],[2006,2010],[2011,2015],[2016,2020],[2021,2023]
 *   size=10 → [2001,2010],[2011,2020],[2021,2023]
 */
export function buildYearWindows(years: number[], windowSize: number): Array<[number, number]> {
  if (years.length === 0) return [];
  const start = Math.min(...years);
  const end = Math.max(...years);
  const wins: Array<[number, number]> = [];
  let s = start;
  while (s <= end) {
    const e = Math.min(s + windowSize - 1, end);
    wins.push([s, e]);
    s = e + 1;
  }
  return wins;
}

/**
 * 对所有国家生成指定窗口大小的非算术聚合。
 * 仅按 year 切片，绝不把 shadowOrdinalCode 当作连续变量处理。
 */
export function aggregateWindows(records: JointStateRecord[], windowSize: number): WindowAggregation[] {
  const countries = [...new Set(records.map((r) => r.country))].sort();
  const years = [...new Set(records.map((r) => r.year))].sort((a, b) => a - b);
  const windows = buildYearWindows(years, windowSize);
  const out: WindowAggregation[] = [];
  for (const c of countries) {
    const recs = records.filter((r) => r.country === c);
    windows.forEach(([ws, we], idx) => {
      const inWin = recs.filter((r) => r.year >= ws && r.year <= we);
      out.push(aggregateOneWindow(c, windowSize, idx, ws, we, inWin));
    });
  }
  return out;
}

export function buildWindowAggregations(records: JointStateRecord[]): {
  fiveYear: WindowAggregation[];
  tenYear: WindowAggregation[];
} {
  return {
    fiveYear: aggregateWindows(records, 5),
    tenYear: aggregateWindows(records, 10),
  };
}

// ---------------------------------------------------------------------------
// 输入不变式校验（确保 Phase 10B 正式结果未被改动）
// ---------------------------------------------------------------------------

export interface InputInvariantResult {
  ok: boolean;
  recordCount: number;
  expectedRecordCount: number;
  stateTotals: StateCounts;
  expectedStateTotals: StateCounts;
  perCountryRecordCount: Record<string, number>;
  expectedPerCountry: number;
  errors: string[];
}

export const EXPECTED_RECORD_COUNT = 92;
export const EXPECTED_STATE_TOTALS: StateCounts = { A: 80, B: 4, C: 3, D: 5 };
export const EXPECTED_PER_COUNTRY = 23;

export function checkInputInvariants(records: JointStateRecord[]): InputInvariantResult {
  const errors: string[] = [];
  const counts = countStates(records);
  if (records.length !== EXPECTED_RECORD_COUNT) {
    errors.push(`recordCount=${records.length}, expected=${EXPECTED_RECORD_COUNT}`);
  }
  (Object.keys(EXPECTED_STATE_TOTALS) as StateCode[]).forEach((k) => {
    if (counts[k] !== EXPECTED_STATE_TOTALS[k]) {
      errors.push(`state ${k} count=${counts[k]}, expected=${EXPECTED_STATE_TOTALS[k]}`);
    }
  });
  const perCountry: Record<string, number> = {};
  for (const c of [...new Set(records.map((r) => r.country))].sort()) {
    const n = records.filter((r) => r.country === c).length;
    perCountry[c] = n;
    if (n !== EXPECTED_PER_COUNTRY) errors.push(`country ${c} recordCount=${n}, expected=${EXPECTED_PER_COUNTRY}`);
  }
  return {
    ok: errors.length === 0,
    recordCount: records.length,
    expectedRecordCount: EXPECTED_RECORD_COUNT,
    stateTotals: counts,
    expectedStateTotals: EXPECTED_STATE_TOTALS,
    perCountryRecordCount: perCountry,
    expectedPerCountry: EXPECTED_PER_COUNTRY,
    errors,
  };
}

// ---------------------------------------------------------------------------
// 表达方案评估（§九 / §十一）— 定性结论，结构与数据分离以便测试
// ---------------------------------------------------------------------------

export function evaluatePlans(): PlanEvaluation[] {
  return [
    {
      plan: "A",
      planName: "方案A：K线背景状态色带",
      description: "在现有正式K线后方增加年度状态背景色，状态只作为背景解释层，不改变正式OHLC。",
      criteria: [
        { criterion: "interpretability", rating: "high", reason: "年份后方块颜色即时显示当年状态，直觉性强。" },
        { criterion: "visualClarity", rating: "medium", reason: "背景色可能与K线本身颜色竞争，存在遮挡与视觉混淆风险。" },
        { criterion: "misleadingRisk", rating: "medium", reason: "颜色易被误读为涨跌强度；背景可能遮挡正式K线。" },
        { criterion: "informationDensity", rating: "medium", reason: "每列仅编码一个状态，信息量中等。" },
        { criterion: "compatibilityWithExistingCandles", rating: "high", reason: "作为背景叠加，不侵入正式K线数值轴。" },
        { criterion: "oneYearUsefulness", rating: "high", reason: "1年视图逐列对应，最直接。" },
        { criterion: "fiveYearUsefulness", rating: "medium", reason: "聚合视图中仍为逐列背景，需配合窗口色带才更有效。" },
        { criterion: "tenYearUsefulness", rating: "low", reason: "跨度大时背景色带信息密度下降。" },
        { criterion: "implementationComplexity", rating: "low", reason: "仅需在既有K线渲染后叠加半透明背景。" },
        { criterion: "researchValue", rating: "medium", reason: "解释增量明显，但易被误读。" },
      ],
      overall: "medium",
    },
    {
      plan: "B",
      planName: "方案B：独立联合状态轨道",
      description: "在K线下方增加单独的年度状态轨道（年份 × A/B/C/D），与正式K线数值完全隔离，状态名称可见，支持悬停明细。",
      criteria: [
        { criterion: "interpretability", rating: "high", reason: "状态名称与颜色并列，语义明确，不依赖读者猜色。" },
        { criterion: "visualClarity", rating: "high", reason: "独立轨道，零遮挡，与正式K线数值轴完全分离。" },
        { criterion: "misleadingRisk", rating: "low", reason: "与数值轴隔离，不会把颜色误读为涨跌强度或连续量。" },
        { criterion: "informationDensity", rating: "high", reason: "可同时显示状态、悬停GDP增长/劳动生产率增长/隐含就业增长。" },
        { criterion: "compatibilityWithExistingCandles", rating: "high", reason: "作为附属轨道，不改正式K线。" },
        { criterion: "oneYearUsefulness", rating: "high", reason: "逐列状态 + 悬停明细，1年视图信息最完整。" },
        { criterion: "fiveYearUsefulness", rating: "high", reason: "可叠加窗口主导状态 / 构成条，5年视图仍清晰。" },
        { criterion: "tenYearUsefulness", rating: "medium", reason: "需配合窗口聚合（dominantState + containsD），但轨道本身可承载窗口摘要。" },
        { criterion: "implementationComplexity", rating: "medium", reason: "需额外布局一条轨道并接悬停交互。" },
        { criterion: "researchValue", rating: "high", reason: "解释增量最高且误导风险最低。" },
      ],
      overall: "high",
    },
    {
      plan: "C",
      planName: "方案C：离散影子K线语法",
      description: "实验性设计不伪装成连续数值的“状态蜡烛”（A向上实心 / B向上警示纹理 / C向下生产率上升标记 / D向下双重恶化标记）。必须使用类别坐标，禁止连续纵轴。",
      criteria: [
        { criterion: "interpretability", rating: "medium", reason: "“蜡烛”形态本身诱导读者寻找开收高低，反而需要额外解释它不是真实OHLC。" },
        { criterion: "visualClarity", rating: "medium", reason: "形态编码信息有限，且需刻意规避连续轴。" },
        { criterion: "misleadingRisk", rating: "high", reason: "“蜡烛”强烈暗示连续/等距/可加总数值，与 shadowOrdinalCode 仅可视化边界直接冲突。" },
        { criterion: "informationDensity", rating: "low", reason: "仅编码状态类别，未超过状态轨道的信息量。" },
        { criterion: "compatibilityWithExistingCandles", rating: "low", reason: "与正式K线争夺“蜡烛”语义，易让读者混用两套坐标。" },
        { criterion: "oneYearUsefulness", rating: "medium", reason: "1年视图下与状态轨道等价，但更易误读。" },
        { criterion: "fiveYearUsefulness", rating: "low", reason: "聚合视图无法用蜡烛表达，无增量。" },
        { criterion: "tenYearUsefulness", rating: "low", reason: "同上。" },
        { criterion: "implementationComplexity", rating: "medium", reason: "必须强制类别渲染、加注“categorical shadow candle”标识。" },
        { criterion: "researchValue", rating: "low", reason: "未提供超出状态轨道的信息增量，却显著增加误导风险。" },
      ],
      overall: "low",
    },
  ];
}

export function buildRecommendation(): RepresentationRecommendation {
  return {
    recommendedPrimaryRepresentation: "B：独立联合状态轨道",
    recommendedSecondaryRepresentation: "A：年度背景状态色带（可开关）",
    rejectedRepresentation: "C：离散影子K线（伪装成连续OHLC）",
    rejectedReason:
      "方案C不提供超出状态轨道的信息增量，但“蜡烛”形态强烈诱导读者将其误读为连续、等距、可加总的数值，" +
      "与 shadowOrdinalCode 仅用于可视化映射的正式边界直接冲突。项目名含“K线”不应成为采用误导性蜡烛设计的理由；" +
      "若未来确需类K线形态，也必须在类别坐标上绘制并明确标注“categorical shadow candle”，且不得进入正式数值轴。",
  };
}

export function buildMisleadingRiskChecks(): MisleadingRiskCheck[] {
  return [
    {
      risk: "颜色被理解为正式涨跌强度",
      mitigatedBy: "正式背景用中性灰柱（高度表幅度，颜色不表状态）；状态仅用独立色带/轨道；图例明确说明。",
      status: "mitigated",
    },
    {
      risk: "A/B/C/D被理解为固定优劣顺序",
      mitigatedBy: "说明文字强调类别语义；D 表示双重收缩但非“最差排名”；C 非“优于”B。",
      status: "mitigated",
    },
    {
      risk: "B与C被误解为+1与-1的对称关系",
      mitigatedBy: "明确 shadowOrdinalCode 仅用于可视化；B(+1) 与 C(-1) 是两种不同结构，非绝对优劣；图表/报告不显示该数值。",
      status: "mitigated",
    },
    {
      risk: "背景色遮挡正式K线",
      mitigatedBy: "背景用低透明度；提供可开关状态层；方案B（独立轨道）彻底隔离。",
      status: "mitigated",
    },
    {
      risk: "5年/10年聚合掩盖少数危机年份",
      mitigatedBy: "除 dominantState 外提供 containsD / containsC / containsB 与 divergenceCount 标记。",
      status: "mitigated",
    },
    {
      risk: "主导状态掩盖窗口内D类年份",
      mitigatedBy: "并列时 dominantState=mixed；containsD 独立风险标记；不设置 D>C>B>A 优先级。",
      status: "mitigated",
    },
  ];
}

// ---------------------------------------------------------------------------
// 危机窗口比较（§八）— 仅读取，不重新分类
// ---------------------------------------------------------------------------

const COMPARISON_WINDOWS: Array<{ key: string; label: string; countries: string[]; start: number; end: number }> = [
  { key: "crisis_2008_2012", label: "2008–2012 危机与恢复", countries: ["CHN", "USA", "JPN", "IND"], start: 2008, end: 2012 },
  { key: "window_2020_2023", label: "2020–2023 疫情与恢复", countries: ["CHN", "USA", "JPN", "IND"], start: 2020, end: 2023 },
];

function improvesUnderstandingNote(country: string, seq: Array<{ stateCode: StateCode; gdpGrowth: number }>): {
  improves: boolean;
  note: string;
} {
  const codes = seq.map((s) => s.stateCode);
  const hasNonA = codes.some((c) => c !== "A");
  const hasD = codes.includes("D");
  const hasC = codes.includes("C");
  const hasB = codes.includes("B");
  if (!hasNonA) {
    return {
      improves: false,
      note: "该窗口全程为 A（广义扩张），状态层与正式 GDP 增长结论一致，未产生额外解释增量。",
    };
  }
  const parts: string[] = [];
  if (hasD) parts.push("D 类双重收缩表明产出与每名就业人员产出同时恶化，比单看 GDP 负增长给出更强动能恶化信号");
  if (hasC) parts.push("C 类生产率上升型收缩表明 GDP 虽降但每名就业人员产出上升（与就业收缩/选择效应相容），正式K线单独看不出这一结构");
  if (hasB) parts.push("B 类投入/就业扩张型增长表明恢复质量不同于 A（每名就业人员产出未同步上升）");
  return {
    improves: true,
    note: "状态层改善了理解：" + parts.join("；") + "。",
  };
}

export function buildWindowComparisons(records: JointStateRecord[]): WindowComparison[] {
  const byCY = new Map<string, JointStateRecord>();
  for (const r of records) byCY.set(`${r.country}:${r.year}`, r);
  return COMPARISON_WINDOWS.map((w) => ({
    key: w.key,
    label: w.label,
    perCountry: w.countries.map((c) => {
      const sequence: Array<{ year: number; stateCode: StateCode; gdpGrowth: number; laborProductivityGrowth: number }> = [];
      for (let y = w.start; y <= w.end; y++) {
        const r = byCY.get(`${c}:${y}`);
        if (!r) continue;
        sequence.push({
          year: r.year,
          stateCode: r.stateCode,
          gdpGrowth: r.gdpGrowth,
          laborProductivityGrowth: r.laborProductivityGrowth,
        });
      }
      const { improves, note } = improvesUnderstandingNote(
        c,
        sequence.map((s) => ({ stateCode: s.stateCode, gdpGrowth: s.gdpGrowth })),
      );
      return { country: c, sequence, improvesUnderstanding: improves, note };
    }),
  }));
}

export function buildFormalBoundary(): FormalBoundary {
  return {
    currentRole: "experimentalShadowState",
    formalScoreEligible: false,
    formalCloseEligible: false,
    displayLayerEligible: true,
    note: "联合状态只进入解释与展示层，不改变正式数值；shadowOrdinalCode 仍仅用于可视化，禁止进入正式评分或正式Close。",
  };
}

export function buildVisualSensitivitySummary(records: JointStateRecord[], generatedAt: string): VisualSensitivitySummary {
  const inv = checkInputInvariants(records);
  return {
    schemaVersion: PHASE10C_SCHEMA_VERSION,
    generatedAt,
    inputRecordCount: inv.recordCount,
    inputStateTotals: inv.stateTotals,
    perCountryRecordCount: inv.perCountryRecordCount,
    planEvaluations: evaluatePlans(),
    recommendation: buildRecommendation(),
    misleadingRiskChecks: buildMisleadingRiskChecks(),
    windowComparisons: buildWindowComparisons(records),
    formalBoundary: buildFormalBoundary(),
    shadowOrdinalCodeBoundary: SHADOW_ORDINAL_CODE_BOUNDARY,
    conclusion:
      "推荐以「独立联合状态轨道（方案B）」为主表达、「年度背景状态色带（方案A，可开关）」为辅助表达，" +
      "正式拒绝「离散影子K线（方案C）」。联合状态明显改善了美国（C类）与日本（D/C类）危机结构的解释，" +
      "但对全程A的中国与印度增量有限。联合状态适合进入正式展示层，不适合进入正式评分或正式Close。",
  };
}
