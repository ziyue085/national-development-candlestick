/**
 * Phase 14 — 资本形成按需研究轨道：数据接线与展示对象转换服务（仅展示层）。
 *
 * 职责（严格受限，不进入正式数值）：
 *   - 读取 Phase 12 正式产物（data/phase12/staged/grossFixedCapitalFormation.json）
 *     真实年度固定资本形成占 GDP 比重（CHN/USA/JPN/IND，WDI NE.GDI.FTOT.ZS）。
 *   - 读取 Phase 13 规范口径中位数（data/phase13/results/capital-formation-display-validation.json
 *     的 canonicalCountryMedians），用于「本国中位数参考线」，禁止使用重算中位数。
 *   - 与正式 K 线按「年份」对齐；1 年=真实年度值，5/10 年=真实连续资本形成率的窗口
 *     算术均值与最小—最大范围（不对 high/low、I 状态等类别编码做算术运算；不构造资本形成 OHLC）。
 *   - 提供 8 组合网格布局函数 resolveChartLayout（vol × joint × capital），
 *     保证主图最小可读高度并给出窄屏/拥挤告警。
 *
 * 永久边界（继承自 Phase 12/13，不可突破）：
 *   - 固定资本形成占 GDP 是结构性比例，不是资本回报率、不是投资效率。
 *   - 高≠更好，低≠不足；high/low 仅本国历史上下文。
 *   - 不进入正式 Close / Open / High / Low / 评分 / 排名 / K 线。
 *   - 不绘制 I1–I4 第二状态轨道；I 状态不作为轨道编码。
 *   - 相关性≠因果。
 *
 * 注意：刻意不 import Phase 12/13 的 Node 脚本服务（后者用 node:fs）。本文件仅在
 * 浏览器 bundle 中 import 预生成的 JSON，不引入 node:fs。
 */
import stagedJson from "../../data/publicResearch/capitalFormation/grossFixedCapitalFormation.json";
import validationJson from "../../data/publicResearch/capitalFormation/capital-formation-display-validation.json";
import overlayJson from "../../data/publicResearch/capitalFormation/capital-formation-joint-state-overlay.json";
import type { CandleYearSpan } from "../jointStateDisplay";

// —— 类型 ——
interface StagedRecord {
  country: string;
  year: number;
  value: number | null;
  status: string;
}

export interface CapitalFormationCell {
  available: boolean;
  reason?: string;
  kind?: "annual" | "window";
  /** 本国历史中位数参考（%）与本国历史区间（%），所有单元均携带 */
  median?: number;
  histLow?: number;
  histHigh?: number;
  // 年度（1 年）
  year?: number;
  share?: number;
  // 窗口（5/10 年）
  mean?: number;
  min?: number;
  max?: number;
  startYear?: number;
  endYear?: number;
  startShare?: number;
  endShare?: number;
  changePp?: number;
  highYearCount?: number;
  lowYearCount?: number;
  medianCrossingCount?: number;
  dominantBand?: "high" | "low" | "mixed";
  recordCount?: number;
  // 窗口/年度内的探索状态（Phase 10B/11 联合动能分类 I1–I4）分布计数。
  // 仅作中性类别计数，不进入正式数值、不作为优劣/风险编码、不作为轨道绘制。
  iStateCounts?: { I1: number; I2: number; I3: number; I4: number };
  /** 窗口/年度内是否包含 I3（停滞/低动能）类别年 */
  containsI3?: boolean;
  /** 窗口/年度内是否包含 I4（收缩/负动能）类别年 */
  containsI4?: boolean;
}

/** 应用国家代码 → 资本形成国家代码（与 Phase 10B/11 联合状态映射一致） */
const APP_CODE_TO_CAPITAL: Record<string, string> = {
  CN: "CHN",
  US: "USA",
  JP: "JPN",
  IN: "IND",
};

const CAPITAL_COUNTRIES = new Set(["CHN", "USA", "JPN", "IND"]);

export function toCapitalCountryCode(appCode: string): string | null {
  if (CAPITAL_COUNTRIES.has(appCode)) return appCode;
  return APP_CODE_TO_CAPITAL[appCode] ?? null;
}

const ALL_RECORDS: StagedRecord[] = (stagedJson.records as StagedRecord[]).filter(
  (r) => r.status === "available" && typeof r.value === "number",
);

const BY_COUNTRY_YEAR = new Map<string, Map<number, number>>();
for (const r of ALL_RECORDS) {
  if (!BY_COUNTRY_YEAR.has(r.country)) BY_COUNTRY_YEAR.set(r.country, new Map());
  BY_COUNTRY_YEAR.get(r.country)!.set(r.year, r.value as number);
}

// 探索状态（Phase 10B/11 联合动能分类 I1–I4）按 国家×年 索引。
// 来源：Phase 12 joint-state-overlay（92 条，含 exploratoryState）。
// 用途：仅在窗口/年度聚合中作中性类别计数，不进入正式数值、不编码优劣、不绘制轨道。
interface OverlayExploratoryRecord {
  country: string;
  year: number;
  exploratoryState: "I1" | "I2" | "I3" | "I4";
}
const BY_COUNTRY_YEAR_EXPLORATORY = new Map<string, Map<number, "I1" | "I2" | "I3" | "I4">>();
for (const r of overlayJson as unknown as OverlayExploratoryRecord[]) {
  if (!BY_COUNTRY_YEAR_EXPLORATORY.has(r.country)) {
    BY_COUNTRY_YEAR_EXPLORATORY.set(r.country, new Map());
  }
  BY_COUNTRY_YEAR_EXPLORATORY.get(r.country)!.set(r.year, r.exploratoryState);
}

const MEDIANS: Record<string, number> = (
  validationJson as unknown as {
    canonicalCountryMedians: Record<string, number>;
  }
).canonicalCountryMedians;

function medianOf(country: string): number {
  return MEDIANS[country];
}

function histRange(country: string): { low: number; high: number } {
  const m = BY_COUNTRY_YEAR.get(country);
  if (!m || m.size === 0) return { low: NaN, high: NaN };
  let low = Infinity;
  let high = -Infinity;
  for (const v of m.values()) {
    if (v < low) low = v;
    if (v > high) high = v;
  }
  return { low, high };
}

function countMedianCrossings(values: number[], median: number): number {
  let crossings = 0;
  for (let i = 1; i < values.length; i++) {
    const abovePrev = values[i - 1] >= median;
    const aboveCurr = values[i] >= median;
    if (abovePrev !== aboveCurr) crossings += 1;
  }
  return crossings;
}

type IState = "I1" | "I2" | "I3" | "I4";
type IStateCounts = { I1: number; I2: number; I3: number; I4: number };

/**
 * 统计某国 [startYear, endYear] 窗口内各探索状态（I1–I4）的年度数。
 * 仅作中性类别计数；overlay 缺失年份（如 2000）不计入，返回全 0。
 */
function countIStatesForWindow(jc: string, startYear: number, endYear: number): IStateCounts {
  const m = BY_COUNTRY_YEAR_EXPLORATORY.get(jc);
  const counts: IStateCounts = { I1: 0, I2: 0, I3: 0, I4: 0 };
  if (!m) return counts;
  for (let y = startYear; y <= endYear; y++) {
    const st = m.get(y);
    if (st === "I1" || st === "I2" || st === "I3" || st === "I4") counts[st] += 1;
  }
  return counts;
}

/**
 * §七：资本形成轨道（真实 WDI 研究数据）仅允许在真实/合成 Pilot 模式显示。
 * mock（确定性模拟 K 线）模式禁止，避免真实 WDI 轨道与模拟 K 线无提示并置、误导用户。
 */
export function isCapitalTrackAllowedInMode(mode: string): boolean {
  return mode !== "mock";
}

/**
 * 由窗口/年度的 I-state 计数生成展示单元字段（仅当有 overlay 记录时携带；
 * overlay 缺失的年份窗口返回空对象，避免「0 计数」误导为「有数据但为零」）。
 */
function iStateFields(jc: string, startYear: number, endYear: number): Partial<CapitalFormationCell> {
  const counts = countIStatesForWindow(jc, startYear, endYear);
  const total = counts.I1 + counts.I2 + counts.I3 + counts.I4;
  if (total === 0) return {};
  return {
    iStateCounts: counts,
    containsI3: counts.I3 > 0,
    containsI4: counts.I4 > 0,
  };
}

/**
 * 为某国正式 K 线蜡烛序列构建逐蜡烛资本形成展示单元。
 * @param appCountryCode 当前主图国家代码（config.countryCodes[0]）
 * @param candles 正式蜡烛（含 startYear/endYear），顺序即 K 线顺序
 * @param period 当前蜡烛周期（1/5/10）
 */
export function buildCapitalFormationDisplay(
  appCountryCode: string,
  candles: CandleYearSpan[],
  period: number,
): CapitalFormationCell[] {
  const jc = toCapitalCountryCode(appCountryCode);
  if (!jc) {
    return candles.map(() => ({
      available: false,
      reason: "资本形成仅覆盖 CHN/USA/JPN/IND（Phase 12 正式结果），当前国家无可用数据。",
    }));
  }
  const byYear = BY_COUNTRY_YEAR.get(jc);
  const median = medianOf(jc);
  const { low: histLow, high: histHigh } = histRange(jc);
  if (!byYear) {
    return candles.map(() => ({
      available: false,
      reason: `${jc} 无资本形成记录（Phase 12 数据缺失）。`,
    }));
  }

  return candles.map((c) => {
    const base = { median, histLow, histHigh };
    if (period === 1) {
      const v = byYear.get(c.startYear);
      if (v === undefined) {
        return {
          available: false,
          reason: `${c.startYear} 无资本形成记录（超出 2000–2023 范围或缺失）。`,
          ...base,
        };
      }
      return { available: true, kind: "annual", year: c.startYear, share: v, ...iStateFields(jc, c.startYear, c.startYear), ...base };
    }
    // 5 / 10 年视图：窗口内真实连续资本形成率做窗口算术均值 + 最小—最大范围；
    // 仅对连续数值做算术，不对 high/low、I 状态等类别编码做算术运算，不构造资本形成 OHLC。
    const inWin: number[] = [];
    for (let y = c.startYear; y <= c.endYear; y++) {
      const v = byYear.get(y);
      if (v !== undefined) inWin.push(v);
    }
    if (inWin.length === 0) {
      return {
        available: false,
        reason: `${c.startYear}–${c.endYear} 窗口内无资本形成年度（超出 2000–2023 范围）。`,
        ...base,
      };
    }
    const sorted = [...inWin].sort((a, b) => a - b);
    const min = sorted[0];
    const max = sorted[sorted.length - 1];
    const mean = inWin.reduce((s, v) => s + v, 0) / inWin.length;
    const startShare = inWin[0];
    const endShare = inWin[inWin.length - 1];
    const changePp = endShare - startShare;
    const highYearCount = inWin.filter((v) => v >= median).length;
    const lowYearCount = inWin.length - highYearCount;
    const medianCrossingCount = countMedianCrossings(inWin, median);
    const dominantBand: "high" | "low" | "mixed" =
      highYearCount > lowYearCount ? "high" : lowYearCount > highYearCount ? "low" : "mixed";
    return {
      available: true,
      kind: "window",
      mean,
      min,
      max,
      startYear: c.startYear,
      endYear: c.endYear,
      startShare,
      endShare,
      changePp,
      highYearCount,
      lowYearCount,
      medianCrossingCount,
      dominantBand,
      recordCount: inWin.length,
      ...iStateFields(jc, c.startYear, c.endYear),
      ...base,
    };
  });
}

// ---------------------------------------------------------------------------
// 8 组合网格布局（vol × joint × capital）
// ---------------------------------------------------------------------------

export type TrackKind = "volume" | "joint" | "capital";

export interface ChartLayoutInput {
  showVolume: boolean;
  showJointStateTrack: boolean;
  showCapitalFormationTrack: boolean;
  /** 视口宽度（px），用于窄屏轨道高度自适应与告警 */
  viewportWidth: number;
}

export interface GridBox {
  /** grid / xAxis / yAxis 共用索引 */
  index: number;
  kind: TrackKind | "main";
  /** 百分比数值（消费端需拼接 "%"） */
  top: number;
  height: number;
}

export interface ChartLayout {
  grids: GridBox[];
  xAxisCount: number;
  yAxisCount: number;
  mainTopPct: number;
  mainHeightPct: number;
  /** 当前激活的底部轨道（top→bottom 顺序：volume → joint → capital） */
  trackBoxes: GridBox[];
  warnings: string[];
  valid: boolean;
}

const LEGEND_TOP = 6; // 顶部图例预留（%）
const SLIDER_BOTTOM = 4; // 底部 dataZoom 滑块预留（%）
const GAP_MAIN_TO_TRACK = 1.5; // 主图与首个底部轨道间距（%）
const GAP_TRACK = 1.0; // 轨道之间间距（%）
const MIN_MAIN_HEIGHT = 30; // 主图最小可读高度（%），低于则告警

function trackHeightsForWidth(w: number): Record<TrackKind, number> {
  if (w >= 1024) return { volume: 13, joint: 8, capital: 8 };
  if (w >= 600) return { volume: 12, joint: 7.5, capital: 7.5 };
  return { volume: 11, joint: 7, capital: 7 };
}

/**
 * 解析当前开关组合下的网格布局（最多 4 个 grid：主图 + Volume + 联合状态 + 资本形成）。
 * 主图永远位于 grid0 顶部；底部轨道按 top→bottom 固定顺序 volume→joint→capital 堆叠。
 * 返回消费端可直接使用的百分比（top/height 为数值，需拼接 "%"）。
 */
export function resolveChartLayout(input: ChartLayoutInput): ChartLayout {
  const { showVolume, showJointStateTrack, showCapitalFormationTrack, viewportWidth } = input;
  const th = trackHeightsForWidth(viewportWidth);

  const active: { kind: TrackKind; h: number }[] = [];
  if (showVolume) active.push({ kind: "volume", h: th.volume });
  if (showJointStateTrack) active.push({ kind: "joint", h: th.joint });
  if (showCapitalFormationTrack) active.push({ kind: "capital", h: th.capital });

  const sumTracks = active.reduce((s, t) => s + t.h, 0);
  const gaps = active.length > 0 ? (active.length - 1) * GAP_TRACK : 0;
  const mainTop = LEGEND_TOP;
  const mainBottom =
    100 - SLIDER_BOTTOM - sumTracks - gaps - (active.length > 0 ? GAP_MAIN_TO_TRACK : 0);
  const mainHeight = mainBottom - mainTop;

  // 从主图下沿向下堆叠底部轨道
  let y = mainBottom + (active.length > 0 ? GAP_MAIN_TO_TRACK : 0);
  const trackBoxes: GridBox[] = active.map((t, idx) => {
    const box: GridBox = { index: idx + 1, kind: t.kind, top: y, height: t.h };
    y = y + t.h + GAP_TRACK;
    return box;
  });

  const grids: GridBox[] = [
    { index: 0, kind: "main", top: mainTop, height: mainHeight },
    ...trackBoxes,
  ];

  const warnings: string[] = [];
  if (mainHeight < MIN_MAIN_HEIGHT) {
    warnings.push(
      `主图高度仅 ${mainHeight.toFixed(1)}%（<${MIN_MAIN_HEIGHT}%），多轨道叠加下可读性下降；建议在窄屏减少同时开启的底部轨道。`,
    );
  }
  if (mainHeight <= 0) {
    warnings.push("主图高度为非正，布局不可用（轨道总高超出可用空间）。");
  }

  return {
    grids,
    xAxisCount: grids.length,
    yAxisCount: grids.length,
    mainTopPct: mainTop,
    mainHeightPct: mainHeight,
    trackBoxes,
    warnings,
    valid: mainHeight > 0,
  };
}

/** 取某类激活轨道的 grid 索引（未激活返回 -1） */
export function trackIndex(layout: ChartLayout, kind: TrackKind): number {
  const b = layout.trackBoxes.find((t) => t.kind === kind);
  return b ? b.index : -1;
}
