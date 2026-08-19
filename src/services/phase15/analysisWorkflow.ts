/**
 * Phase 15 — 国家发展分析工作流与产品价值验证：规则驱动的分析摘要服务。
 *
 * 职责（仅描述层 / 解释层，严格受限，不进入正式数值）：
 *   - 复用 Phase 11 联合状态展示（buildJointStateDisplay）与 Phase 14 资本形成展示
 *     （buildCapitalFormationDisplay），把「趋势 + 联合状态 + 资本形成 + 危机/恢复」
 *     组装为结构化、可复核的分析摘要。
 *   - 每条自动摘要都必须可追溯到 {sourceIndicator, sourceField, calcRule, timeWindow}。
 *   - 自动摘要仅使用允许的描述句式（见 §十二）；生成文本若命中禁用词则直接抛错
 *     （fail-fast），保证不会把优劣评分 / 排名 / 预测 / 因果结论 / NDRI 写入产物。
 *
 * 永久边界（继承自 Phase 8/10B/11/12/13/14，不可突破）：
 *   - A/B/C/D 是类别型状态，不是评分、不是排名、不是正式 Close。
 *   - 资本形成占 GDP 是结构性比例，不是资本回报率 / 投资效率；高≠更好，低≠不足。
 *   - 相关性≠因果；不生成政策或事件的因果归因；不构造综合指数；不启动 NDRI。
 *
 * 注意：本文件仅在浏览器 bundle 中 import 预生成 JSON（经由 phase11/14 服务），
 * 不引入 node:fs。
 */
import type { CandleTrend, DevelopmentRegime } from "../../models/candle";
import { TREND_META, REGIME_META } from "../../config";
import {
  buildJointStateDisplay,
  cellStateCode,
  JOINT_STATE_META,
  type JointStateDisplayCell,
  type StateCode,
} from "../jointStateDisplay";
import {
  buildCapitalFormationDisplay,
  isCapitalTrackAllowedInMode,
  type CapitalFormationCell,
} from "../phase14/capitalFormationDisplay";

export type CandlePeriod = 1 | 5 | 10;

/** 摘要条目的方法学类别（§三 正式结论必须区分） */
export type SummaryCategory =
  | "dataFact" // 直接数据事实
  | "descriptiveRelation" // 描述性关系
  | "reasonableInference" // 合理推断
  | "unverifiedMechanism"; // 尚未验证的机制解释（本服务不生成此类条目）

export interface SummaryItem {
  text: string;
  category: SummaryCategory;
  /** 来源指标：composite / jointState / capitalFormation */
  sourceIndicator: string;
  /** 来源字段：close / stateCode / share ... */
  sourceField: string;
  /** 计算规则：window-end-minus-start / latest-annual / dominantState / window-mean ... */
  calcRule: string;
  /** 时间窗口：2015-2020 / annual 2019 */
  timeWindow: string;
}

export interface WorkflowStep {
  id: string;
  title: string;
  required: boolean;
  defaultExpanded: boolean;
  researchOnly: boolean;
  available: boolean;
  hint: string;
}

export type CrisisType = "crisis" | "recovery";

export interface CrisisNode {
  year: string;
  type: CrisisType;
  label: string;
  items: SummaryItem[];
}

export interface TrendSection {
  period: CandlePeriod;
  changePp: number;
  from: number;
  to: number;
  startTrendLabel: string;
  endTrendLabel: string;
  localHighYears: string[];
  localLowYears: string[];
  items: SummaryItem[];
}

export interface JointStateSection {
  available: boolean;
  latestState: string;
  latestStateLabel: string;
  containsD: boolean;
  divergenceCount: number;
  recentChange: string;
  items: SummaryItem[];
}

export interface CapitalFormationSection {
  available: boolean;
  allowed: boolean;
  currentOrMean?: number;
  median?: number;
  diffPp?: number;
  band?: "high" | "low" | "mixed";
  items: SummaryItem[];
}

export interface AnalysisSummary {
  country: string;
  period: CandlePeriod;
  datasetMode: string;
  generatedAt: string;
  steps: WorkflowStep[];
  trend: TrendSection;
  jointState: JointStateSection;
  capitalFormation: CapitalFormationSection;
  crisisRecovery: CrisisNode[];
  limitations: SummaryItem[];
}

/** 工作流服务对蜡烛的最小输入（含 CandleYearSpan 所需 startYear/endYear） */
export interface WorkflowCandleInput {
  id: string;
  startYear: number;
  endYear: number;
  open: number;
  close: number;
  high: number;
  low: number;
  trend: CandleTrend;
  regime: DevelopmentRegime;
}

/**
 * §十二 禁用词：命中即视为越界（自动摘要不得出现优劣评分 / 因果归因 / 预测 / 政策成功等）。
 * 服务在生成每条摘要后会做 fail-fast 自检，命中即抛错，避免越界文本进入产物。
 */
export const FORBIDDEN_PHRASES = [
  "非常优秀",
  "前景强劲",
  "投资效率很高",
  "政策成功",
  "危机已经结束",
  "未来将持续增长",
  "导致",
  "得益于",
  "归功于",
  "推高",
  "拉动",
  "引发",
];

const CRISIS_REGIMES: DevelopmentRegime[] = ["externalShock", "institutionalCrisis"];
const RECOVERY_REGIMES: DevelopmentRegime[] = ["recovery"];

function guardText(text: string): string {
  for (const p of FORBIDDEN_PHRASES) {
    if (text.includes(p)) {
      throw new Error(`Phase15 summary generated forbidden phrase "${p}": ${text}`);
    }
  }
  return text;
}

function makeItem(
  text: string,
  category: SummaryCategory,
  sourceIndicator: string,
  sourceField: string,
  calcRule: string,
  timeWindow: string,
): SummaryItem {
  return { text: guardText(text), category, sourceIndicator, sourceField, calcRule, timeWindow };
}

function fmt(n: number, d = 1): string {
  return n.toFixed(d);
}

function localExtremaYears(candles: WorkflowCandleInput[]): { highs: string[]; lows: string[] } {
  if (candles.length === 0) return { highs: [], lows: [] };
  let maxH = -Infinity;
  let minL = Infinity;
  for (const c of candles) {
    if (c.high > maxH) maxH = c.high;
    if (c.low < minL) minL = c.low;
  }
  const highs = candles.filter((c) => c.high === maxH).map((c) => `${c.startYear}–${c.endYear}`);
  const lows = candles.filter((c) => c.low === minL).map((c) => `${c.startYear}–${c.endYear}`);
  return { highs, lows };
}

function buildTrendSection(
  candles: WorkflowCandleInput[],
  period: CandlePeriod,
  timeWindow: string,
): TrendSection {
  const first = candles[0];
  const last = candles[candles.length - 1];
  const from = first.open;
  const to = last.close;
  const changePp = to - from;
  const startTrendLabel = TREND_META[first.trend].label;
  const endTrendLabel = TREND_META[last.trend].label;
  const { highs, lows } = localExtremaYears(candles);

  const items: SummaryItem[] = [];
  items.push(
    makeItem(
      `所选周期主图综合得分：期初 ${fmt(from)} → 期末 ${fmt(to)}（${changePp >= 0 ? "+" : ""}${fmt(changePp)} 点）`,
      "dataFact",
      "composite",
      "close",
      "window-end-minus-start",
      timeWindow,
    ),
  );
  items.push(
    makeItem(
      `期末趋势状态：${endTrendLabel}（趋势分类，非优劣评分）`,
      "descriptiveRelation",
      "composite",
      "trend",
      "trend-label-of-last-candle",
      timeWindow,
    ),
  );
  if (changePp > 1) {
    items.push(
      makeItem("该窗口综合得分整体上行（多根 K 线观察，非单年结论）", "reasonableInference", "composite", "close", "sign-of-change", timeWindow),
    );
  } else if (changePp < -1) {
    items.push(
      makeItem("该窗口综合得分整体下行（多根 K 线观察，非单年结论）", "reasonableInference", "composite", "close", "sign-of-change", timeWindow),
    );
  } else {
    items.push(
      makeItem("该窗口综合得分基本持平", "reasonableInference", "composite", "close", "sign-of-change", timeWindow),
    );
  }
  return {
    period,
    changePp,
    from,
    to,
    startTrendLabel,
    endTrendLabel,
    localHighYears: highs,
    localLowYears: lows,
    items,
  };
}

function buildJointSection(
  appCountryCode: string,
  candles: WorkflowCandleInput[],
  period: CandlePeriod,
): JointStateSection {
  const jointDisplay: JointStateDisplayCell[] = buildJointStateDisplay(appCountryCode, candles, period);
  const last = jointDisplay[jointDisplay.length - 1];
  if (!last || !last.available) {
    return {
      available: false,
      latestState: "N/A",
      latestStateLabel: "无可用联合状态",
      containsD: false,
      divergenceCount: 0,
      recentChange: "该周期无 Phase 10B 联合状态（超出 2001–2023 或缺失）。",
      items: [
        makeItem(
          "该周期无可用联合状态（联合状态仅覆盖 CHN/USA/JPN/IND，2001–2023）。",
          "dataFact",
          "jointState",
          "stateCode",
          "availability-check",
          `${candles[0]?.startYear ?? "?"}-${candles[candles.length - 1]?.endYear ?? "?"}`,
        ),
      ],
    };
  }

  let latestState: StateCode | "mixed";
  let containsD: boolean;
  let divergenceCount: number;
  let dominantShareNote = "";
  if (last.kind === "annual") {
    latestState = last.record.stateCode;
    containsD = latestState === "D";
    divergenceCount = latestState === "B" || latestState === "C" ? 1 : 0;
  } else {
    latestState = last.aggregation.dominantState;
    containsD = last.aggregation.containsD;
    divergenceCount = last.aggregation.divergenceCount;
    dominantShareNote = `（主导状态出现占比 ${fmt(last.aggregation.dominantStateShare * 100, 0)}%，不代表窗口内无危机/背离年）`;
  }
  const latestStateLabel = latestState === "mixed" ? "混合（并列最多）" : JOINT_STATE_META[latestState].nameZh;

  // 与上一单元比较，给出「最近一次状态变化」
  let recentChange = "该窗口为单根，无前一状态可比较。";
  if (jointDisplay.length >= 2) {
    const prev = jointDisplay[jointDisplay.length - 2];
    const prevCode = prev.available ? cellStateCode(prev) : null;
    const curCode = cellStateCode(last);
    if (prevCode && curCode && prevCode !== curCode) {
      recentChange = `最近一次联合状态变化：${prevCode} → ${curCode}。`;
    } else if (prevCode && curCode) {
      recentChange = `最近一次联合状态未变化（仍为 ${curCode}）。`;
    }
  }

  const timeWindow = `${candles[0]?.startYear ?? "?"}-${candles[candles.length - 1]?.endYear ?? "?"}`;
  const items: SummaryItem[] = [];
  items.push(
    makeItem(
      `最近联合动能状态：${latestState} ${latestStateLabel}`,
      "dataFact",
      "jointState",
      "stateCode",
      last.kind === "annual" ? "latest-annual" : "dominantState",
      timeWindow,
    ),
  );
  if (containsD) {
    items.push(
      makeItem(`该窗口包含 D 类同步收缩年${dominantShareNote}`, "descriptiveRelation", "jointState", "containsD", "window-contains-D", timeWindow),
    );
  } else {
    items.push(
      makeItem(`该窗口未出现 D 类同步收缩年${dominantShareNote}`, "descriptiveRelation", "jointState", "containsD", "window-contains-D", timeWindow),
    );
  }
  if (divergenceCount > 0) {
    items.push(
      makeItem(`窗口内方向背离年（B+C）${divergenceCount} 个`, "descriptiveRelation", "jointState", "divergenceCount", "window-divergence-count", timeWindow),
    );
  }
  items.push(
    makeItem("A/B/C/D 为描述性分类（由 GDP 与每名就业人员 GDP 增长率共同决定），非评分、非排名、非正式 Close。", "dataFact", "jointState", "stateCode", "boundary-note", timeWindow),
  );
  return {
    available: true,
    latestState,
    latestStateLabel,
    containsD,
    divergenceCount,
    recentChange,
    items,
  };
}

function buildCapitalSection(
  appCountryCode: string,
  candles: WorkflowCandleInput[],
  period: CandlePeriod,
  datasetMode: string,
): CapitalFormationSection {
  const allowed = isCapitalTrackAllowedInMode(datasetMode);
  const timeWindow = `${candles[0]?.startYear ?? "?"}-${candles[candles.length - 1]?.endYear ?? "?"}`;
  if (!allowed) {
    return {
      available: false,
      allowed: false,
      items: [
        makeItem(
          "模拟模式下真实 WDI 资本形成轨道已隐藏，不显示（避免真实数据与模拟 K 线无提示并置）。",
          "dataFact",
          "capitalFormation",
          "share",
          "mode-boundary",
          timeWindow,
        ),
      ],
    };
  }
  const capitalDisplay: CapitalFormationCell[] = buildCapitalFormationDisplay(appCountryCode, candles, period);
  const last = capitalDisplay[capitalDisplay.length - 1];
  if (!last || !last.available || last.median == null) {
    return {
      available: false,
      allowed: true,
      items: [
        makeItem(
          "该周期无可用资本形成数据（资本形成仅覆盖 CHN/USA/JPN/IND，2000–2023）。",
          "dataFact",
          "capitalFormation",
          "share",
          "availability-check",
          timeWindow,
        ),
      ],
    };
  }

  const isAnnual = last.kind === "annual";
  const value = isAnnual ? (last.share as number) : (last.mean as number);
  const median = last.median as number;
  const diffPp = value - median;
  // 窗口单元自带 dominantBand；年度单元按相对中位数推导 high/low（仅本国历史上下文）。
  const band: "high" | "low" | "mixed" = last.dominantBand ?? (value >= median ? "high" : "low");

  const items: SummaryItem[] = [];
  items.push(
    makeItem(
      `固定资本形成占 GDP：${fmt(value)}%（${period} 年${isAnnual ? "年度值" : "窗口均值"}）`,
      "dataFact",
      "capitalFormation",
      "share",
      isAnnual ? "annual-value" : "window-mean",
      timeWindow,
    ),
  );
  items.push(
    makeItem(`本国历史中位数参考：${fmt(median)}%`, "dataFact", "capitalFormation", "median", "canonical-median", timeWindow),
  );
  items.push(
    makeItem(
      `${diffPp >= 0 ? "高于" : "低于"}本国历史中位数 ${fmt(Math.abs(diffPp))} pp（仅结构上下文，不表示质量）`,
      "descriptiveRelation",
      "capitalFormation",
      "share-vs-median",
      "diff-from-median",
      timeWindow,
    ),
  );
  if (band) {
    items.push(
      makeItem(
        `窗口内 ${band === "high" ? "高于" : band === "low" ? "低于" : "横跨"}中位数年占多数（high/low 仅本国历史上下文）`,
        "descriptiveRelation",
        "capitalFormation",
        "dominantBand",
        "band-dominance",
        timeWindow,
      ),
    );
  }
  if (last.iStateCounts) {
    const c = last.iStateCounts;
    items.push(
      makeItem(
        `窗口内探索状态计数 I1=${c.I1} I2=${c.I2} I3=${c.I3} I4=${c.I4}（仅类别计数，非风险等级）`,
        "descriptiveRelation",
        "capitalFormation",
        "iStateCounts",
        "exploratory-state-count",
        timeWindow,
      ),
    );
  }
  items.push(
    makeItem(
      "固定资本形成占 GDP 是结构性比例，不是资本回报率/投资效率；高占比≠高质量增长，低占比≠投资不足。",
      "dataFact",
      "capitalFormation",
      "share",
      "boundary-note",
      timeWindow,
    ),
  );
  return {
    available: true,
    allowed: true,
    currentOrMean: value,
    median,
    diffPp,
    band,
    items,
  };
}

function buildCrisisRecovery(candles: WorkflowCandleInput[]): CrisisNode[] {
  const nodes: CrisisNode[] = [];
  for (const c of candles) {
    const isCrisis = CRISIS_REGIMES.includes(c.regime) || c.trend === "strongContraction";
    const isRecovery = RECOVERY_REGIMES.includes(c.regime);
    if (!isCrisis && !isRecovery) continue;
    const type: CrisisType = isCrisis ? "crisis" : "recovery";
    const label = REGIME_META[c.regime].label;
    const desc = REGIME_META[c.regime].description;
    const timeWindow = `${c.startYear}-${c.endYear}`;
    nodes.push({
      year: timeWindow,
      type,
      label,
      items: [
        makeItem(
          `阶段识别为 ${label}：${desc}`,
          "dataFact",
          "composite",
          "regime",
          "regime-classification",
          timeWindow,
        ),
        makeItem(
          "该阶段为描述性识别结果，不提供危机/恢复的因果来源或结束判定。",
          "descriptiveRelation",
          "composite",
          "regime",
          "regime-boundary",
          timeWindow,
        ),
      ],
    });
  }
  return nodes;
}

function buildLimitations(datasetMode: string, candles: WorkflowCandleInput[]): SummaryItem[] {
  const items: SummaryItem[] = [];
  items.push(
    makeItem(
      "A/B/C/D 与资本形成均为展示/描述层，不进入正式 Close / 评分 / 排名 / K 线。",
      "dataFact",
      "jointState",
      "stateCode",
      "boundary-note",
      "all",
    ),
  );
  items.push(
    makeItem(
      "相关性≠因果；本摘要不给出政策或事件的因果结论，也不构造综合指数或 NDRI。",
      "dataFact",
      "composite",
      "n/a",
      "method-boundary",
      "all",
    ),
  );
  items.push(
    makeItem(
      "本摘要为启发式描述，非真实用户验证结果；真实用户验证与移动端真机验证均未完成。",
      "dataFact",
      "composite",
      "n/a",
      "validation-boundary",
      "all",
    ),
  );
  if (datasetMode === "mock") {
    items.push(
      makeItem(
        "当前为模拟模式：联合状态来自真实 Phase 10B 数据，与模拟 K 线并置，仅供结构练习，不表示真实国家发展评价。",
        "dataFact",
        "jointState",
        "stateCode",
        "mode-boundary",
        "all",
      ),
    );
  }
  items.push(
    makeItem(
      "数据缺失年份未以 0 填充；缺失≠发展水平为零。",
      "dataFact",
      "composite",
      "coverage",
      "missing-not-zero",
      "all",
    ),
  );
  return items;
}

function buildSteps(
  candles: WorkflowCandleInput[],
  jointAvailable: boolean,
  capitalAllowed: boolean,
): WorkflowStep[] {
  return [
    {
      id: "country",
      title: "第一步：选择国家",
      required: true,
      defaultExpanded: true,
      researchOnly: false,
      available: true,
      hint: "CHN / USA / JPN / IND；Pilot 模式仅开放四国，不混用模拟国家。",
    },
    {
      id: "period",
      title: "第二步：选择周期（1 / 5 / 10 年）",
      required: true,
      defaultExpanded: true,
      researchOnly: false,
      available: true,
      hint: "1 年看年度变化与状态切换；5 年看中期趋势与危机恢复；10 年看长期结构变化、减少单年噪声。",
    },
    {
      id: "trend",
      title: "第三步：读主图趋势与转折",
      required: true,
      defaultExpanded: true,
      researchOnly: false,
      available: candles.length > 0,
      hint: "看多根 K 线的高低点与趋势，不凭单一年份下长期结论。",
    },
    {
      id: "joint",
      title: "第四步：读 A/B/C/D 联合状态",
      required: true,
      defaultExpanded: true,
      researchOnly: false,
      available: jointAvailable,
      hint: "A 同步扩张 / B 投入扩张型增长 / C 生产率上升型收缩 / D 同步收缩；为分类，非评分。",
    },
    {
      id: "capital",
      title: "第五步：按需查看固定资本形成",
      required: false,
      defaultExpanded: false,
      researchOnly: false,
      available: capitalAllowed,
      hint: "真实 WDI；高≠更好，低≠不足；仅本国历史中位数上下文。",
    },
    {
      id: "crisis",
      title: "第六步：识别危机、恢复与背离",
      required: false,
      defaultExpanded: true,
      researchOnly: false,
      available: true,
      hint: "regime 标签 externalShock / recovery 等；D 状态与方向背离年。",
    },
    {
      id: "conclude",
      title: "第七步：形成结论并列出限制",
      required: false,
      defaultExpanded: true,
      researchOnly: false,
      available: true,
      hint: "区分数据事实 / 描述关系 / 合理推断 / 未验证机制。",
    },
    {
      id: "research",
      title: "研究模式：I 状态计数 / 背离年 / 中位数穿越",
      required: false,
      defaultExpanded: false,
      researchOnly: true,
      available: true,
      hint: "仅类别计数，非风险等级，仅在展开研究模式时显示。",
    },
  ];
}

/**
 * 构建某国当前视图的分析摘要（规则驱动、可复核、无越界文本）。
 * @param appCountryCode 当前主图国家代码（CN/US/JP/IN 或 CHN/USA/JPN/IND 均可）
 * @param candles 当前周期蜡烛序列（最小输入即可）
 * @param period 当前蜡烛周期 1/5/10
 * @param datasetMode mock / fixturePilot / realPilot
 */
export function buildAnalysisSummary(
  appCountryCode: string,
  candles: WorkflowCandleInput[],
  period: CandlePeriod,
  datasetMode: string,
): AnalysisSummary {
  const timeWindow = candles.length
    ? `${candles[0].startYear}-${candles[candles.length - 1].endYear}`
    : "n/a";
  const trend = buildTrendSection(candles, period, timeWindow);
  const joint = buildJointSection(appCountryCode, candles, period);
  const capital = buildCapitalSection(appCountryCode, candles, period, datasetMode);
  const crisisRecovery = buildCrisisRecovery(candles);
  const limitations = buildLimitations(datasetMode, candles);
  const steps = buildSteps(candles, joint.available, capital.allowed);

  return {
    country: appCountryCode,
    period,
    datasetMode,
    generatedAt: new Date().toISOString().slice(0, 10),
    steps,
    trend,
    jointState: joint,
    capitalFormation: capital,
    crisisRecovery,
    limitations,
  };
}

/**
 * §二十二 / §十九：Phase 15 不授予任何正式资格。
 * 分析摘要仅为描述层原型，不进入正式 Close / 评分 / 排名，不启动 NDRI。
 */
export const PHASE15_FORMAL_ELIGIBILITY = {
  formalCloseEligible: false,
  formalScoreEligible: false,
  formalRankingEligible: false,
  ndriEligible: false,
} as const;
