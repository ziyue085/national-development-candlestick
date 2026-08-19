/**
 * Phase 11 — 联合动能状态展示层服务（数据接线与展示对象转换）。
 *
 * 职责（仅展示层 / 解释层，不进入正式数值）：
 *   - 读取 Phase 10B 正式年度联合状态（CHN/USA/JPN/IND，2001–2023，共 92 条），
 *     并与当前正式 K 线页面蜡烛按「年份」对齐。
 *   - 1 年视图：每根年度蜡烛对应一条年度状态。
 *   - 5 年 / 10 年视图：窗口非算术聚合（状态计数 / 主导状态 / 含 D 标记 / 方向背离数 /
 *     窗口内切换次数），不对 shadowOrdinalCode 求平均、累计或回归。
 *   - 提供状态视觉元数据（颜色 / 边框样式 / 名称 / 解释），满足 §八（A、D 同向；
 *     B、C 方向背离，使用边框纹理 + 字母作为非颜色编码）。
 *
 * 边界（继承自 Phase 10B / 10C，不可突破）：
 *   - A/B/C/D 是类别型状态，不是连续经济量、不是正式评分、不是正式 Close。
 *   - shadowOrdinalCode 仅用于内部可视化映射；本服务绝不把它作为数值字段暴露、
 *     显示或参与计算。展示单元不携带 shadowOrdinalCode。
 *   - 缺少年份（如 2000：缺上一年度劳动生产率水平，无法计算增长率）显式标记为不可用。
 *
 * 注意：本文件刻意不 import phase10b / phase10c / phase10 服务层
 * （后者在 Node 脚本中使用 node:fs）。为保证浏览器 bundle 不引入 node:fs，
 * 这里本地复制了与 Phase 10C 完全一致的「非算术窗口聚合」纯函数。
 */
import jointStateJson from "../data/publicResearch/jointState.json";

export type StateCode = "A" | "B" | "C" | "D";

/** Phase 10B 年度联合状态记录（展示所需的字段子集） */
export interface JointStateRecord {
  country: string;
  year: number;
  gdpGrowth: number;
  laborProductivityGrowth: number;
  impliedEmploymentGrowth: number | null;
  stateCode: StateCode;
  stateNameZh: string;
  stateNameEn: string;
  interpretation: string;
}

export interface StateCounts {
  A: number;
  B: number;
  C: number;
  D: number;
}

/** 窗口非算术聚合结果（与 Phase 10C 同构，本地复制以避免 node:fs 进入浏览器包） */
export interface WindowAggregation {
  country: string;
  windowSize: number;
  windowIndex: number;
  windowStart: number;
  windowEnd: number;
  recordCount: number;
  stateCounts: StateCounts;
  dominantState: StateCode | "mixed";
  dominantStateShare: number;
  divergenceCount: number;
  broadContractionCount: number;
  stateChangeCountWithinWindow: number;
  containsB: boolean;
  containsC: boolean;
  containsD: boolean;
}

/** 类别状态 + 窗口并列时的 mixed */
export type JointMomentumState = StateCode | "mixed";

/** 单根正式 K 线（按年份对齐用的最小视图） */
export interface CandleYearSpan {
  startYear: number;
  endYear: number;
}

/** 逐蜡烛的联合状态展示单元（展示层对象，不携带任何数值 ordinal） */
export type JointStateDisplayCell =
  | { available: false; reason: string }
  | { available: true; kind: "annual"; record: JointStateRecord }
  | { available: true; kind: "window"; aggregation: WindowAggregation; windowStart: number; windowEnd: number };

/** 与规范 §十七 命名对齐（避免过度抽象，实为展示单元别名） */
export type JointStateDisplayRecord = JointStateDisplayCell;
/** 窗口聚合类型别名 */
export type JointStateWindowAggregate = WindowAggregation;
/** 展示设置（与配置中的两个开关对应） */
export interface JointStateDisplaySettings {
  showTrack: boolean;
  showBackground: boolean;
}

export interface JointStateDisplayMeta {
  nameZh: string;
  nameEn: string;
  color: string;
  /** 非颜色编码：B 虚线、C 点线、A/D 实线 */
  borderStyle: "solid" | "dashed" | "dotted";
  description: string;
  explanation: string;
}

/**
 * 状态视觉元数据。颜色设计体现：
 *   - A（稳定扩张）与 D（明显收缩）是同向/反向的「完整状态」；
 *   - B（投入/就业扩张型增长）为暖色 + 虚线边框（警示型）；
 *   - C（生产率上升型收缩）为冷色 + 点线边框（结构背离型）；
 *   B 与 C 不是 +1 与 -1 的简单对称优劣关系。
 */
export const JOINT_STATE_META: Record<StateCode, JointStateDisplayMeta> = {
  A: {
    nameZh: "广义扩张",
    nameEn: "Broad-Based Expansion",
    color: "#2e9bd6",
    borderStyle: "solid",
    description: "GDP 增长与每名就业人员 GDP 均增长",
    explanation:
      "总产出与每名就业人员产出同步增长。这不表示就业、收入或福利一定同步改善。",
  },
  B: {
    nameZh: "投入/就业扩张型增长",
    nameEn: "Input/Employment-Led Growth",
    color: "#f6a623",
    borderStyle: "dashed",
    description: "GDP 增长，但每名就业人员 GDP 未同步增长",
    explanation:
      "GDP 增长，但每名就业人员 GDP 未同步增长。该状态与就业或投入扩张、工作时长变化及产业结构变化等机制相容，不能据此确定单一原因。",
  },
  C: {
    nameZh: "生产率上升型收缩",
    nameEn: "Productivity-Up Contraction",
    color: "#9b8cff",
    borderStyle: "dotted",
    description: "GDP 收缩，但每名就业人员 GDP 增长",
    explanation:
      "GDP 收缩，但每名就业人员 GDP 增长。该状态与就业收缩、岗位构成变化或危机期选择效应等机制相容，不等同于技术效率改善。",
  },
  D: {
    nameZh: "广义收缩",
    nameEn: "Broad-Based Contraction",
    color: "#e35d6a",
    borderStyle: "solid",
    description: "GDP 与每名就业人员 GDP 同步收缩",
    explanation: "GDP 和每名就业人员 GDP 均收缩，表示产出与该生产率指标同步恶化。",
  },
};

export const JOINT_STATE_MIXED_META: JointStateDisplayMeta = {
  nameZh: "混合（并列最多）",
  nameEn: "Mixed (tie)",
  color: "#8a97a8",
  borderStyle: "solid",
  description: "窗口内多个状态并列出现次数最多",
  explanation: "窗口内两个以上状态出现次数相同且为最多，不强行指定单一主导状态。",
};

/** 应用国家代码 → 联合状态国家代码（mock 用 CN/US/JP/IN，real Pilot 用 CHN/USA/JPN/IND） */
const APP_CODE_TO_JOINT: Record<string, string> = {
  CN: "CHN",
  US: "USA",
  JP: "JPN",
  IN: "IND",
};

const ALL_RECORDS: JointStateRecord[] = (jointStateJson as unknown as { records: JointStateRecord[] }).records;
const JOINT_COUNTRIES = new Set(ALL_RECORDS.map((r) => r.country));

export function getJointStateRecords(): JointStateRecord[] {
  return ALL_RECORDS;
}

export function getJointCountries(): Set<string> {
  return JOINT_COUNTRIES;
}

/** 把应用国家代码映射到联合状态国家代码；不支持的国家返回 null（展示层显示「不可用」） */
export function toJointCountryCode(appCode: string): string | null {
  if (JOINT_COUNTRIES.has(appCode)) return appCode;
  return APP_CODE_TO_JOINT[appCode] ?? null;
}

// ---------------------------------------------------------------------------
// 非算术窗口聚合（本地复制，与 Phase 10C 完全一致；不引入 node:fs）
// ---------------------------------------------------------------------------

const STATE_ORDER: StateCode[] = ["A", "B", "C", "D"];

function countStates(records: JointStateRecord[]): StateCounts {
  const counts: StateCounts = { A: 0, B: 0, C: 0, D: 0 };
  for (const r of records) counts[r.stateCode] += 1;
  return counts;
}

/** 主导状态：出现次数最多；并列最多 → "mixed"，不使用任何优劣优先级覆盖 */
function dominantStateOfCounts(counts: StateCounts): StateCode | "mixed" {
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

function aggregateWindow(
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
 * 为某国正式 K 线蜡烛序列构建逐蜡烛联合状态展示单元。
 * @param appCountryCode 当前主图国家代码（config.countryCodes[0]）
 * @param candles 正式蜡烛（含 startYear/endYear），顺序即 K 线顺序
 * @param period 当前蜡烛周期（1/5/10）
 */
export function buildJointStateDisplay(
  appCountryCode: string,
  candles: CandleYearSpan[],
  period: number,
): JointStateDisplayCell[] {
  const jc = toJointCountryCode(appCountryCode);
  if (!jc) {
    return candles.map(() => ({
      available: false,
      reason: "联合状态仅覆盖 CHN/USA/JPN/IND（Phase 10B 正式结果），当前国家无可用状态。",
    }));
  }
  const recs = ALL_RECORDS.filter((r) => r.country === jc);
  const byYear = new Map<number, JointStateRecord>();
  for (const r of recs) byYear.set(r.year, r);

  return candles.map((c, idx) => {
    if (period === 1) {
      // 1 年视图：startYear === endYear
      const rec = byYear.get(c.startYear);
      if (!rec) {
        return {
          available: false,
          reason: `${c.startYear} 无联合状态（缺上一年度劳动生产率水平，无法计算增长率；或超出 2001–2023 范围）`,
        };
      }
      return { available: true, kind: "annual", record: rec };
    }
    // 5 / 10 年视图：窗口内年度状态做非算术聚合（绝不对 ordinal 求平均）
    const inWin = recs
      .filter((r) => r.year >= c.startYear && r.year <= c.endYear)
      .sort((a, b) => a.year - b.year);
    if (inWin.length === 0) {
      return {
        available: false,
        reason: `${c.startYear}–${c.endYear} 窗口内无联合状态年度（超出 2001–2023 范围）`,
      };
    }
    const aggregation = aggregateWindow(jc, period, idx, c.startYear, c.endYear, inWin);
    return {
      available: true,
      kind: "window",
      aggregation,
      windowStart: c.startYear,
      windowEnd: c.endYear,
    };
  });
}

/** 取展示单元的状态代码（用于着色）；窗口用 dominantState（可能为 mixed）；不可用返回 null */
export function cellStateCode(cell: JointStateDisplayCell): JointMomentumState | null {
  if (!cell.available) return null;
  return cell.kind === "annual" ? cell.record.stateCode : cell.aggregation.dominantState;
}

/** 取状态视觉元数据；mixed 或不可用回退到中性元数据 */
export function cellMeta(code: JointMomentumState | null): JointStateDisplayMeta {
  if (code === "mixed" || code === null) return JOINT_STATE_MIXED_META;
  return JOINT_STATE_META[code];
}
