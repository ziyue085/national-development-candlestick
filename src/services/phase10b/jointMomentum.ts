/**
 * Phase 10B — 劳动生产率影子动能与 GDP 增长联合状态研究。
 *
 * 数据源（均为既有正式输入，本轮不新增指标、不修改正式 K 线 / 评分）：
 *   - GDP 增长率：World Bank WDI `NY.GDP.MKTP.KD.ZG`，正式输入 data/real/curated/curated.json（Phase 8）。
 *   - 劳动生产率水平：World Bank WDI `SL.GDP.PCAP.EM.KD`（constant 2021 PPP $），
 *     正式输入 data/phase10/staged/laborProductivity.json（Phase 10A）；
 *     劳动生产率增长率由其年度水平值同比计算（computeLaborProductivityGrowth）。
 *   - 隐含就业增长率：按 Phase 10A 逐年乘法会计关系计算（impliedEmploymentGrowth），仅作辅助解释字段，
 *     不参与状态分类。
 *
 * 模型：简单、可解释的 A/B/C/D 四象限联合状态（由 gdpGrowth 与 laborProductivityGrowth 两个信号决定）。
 *   - 状态分类只使用 gdpGrowth 与 laborProductivityGrowth；
 *   - 零值边界使用 > 0 / <= 0，并对纯浮点机器误差（abs < 1e-9）视为 0；
 *   - 真实的小幅增长（如 0.01%）不会被归零。
 *
 * 禁止：
 *   - 不得修改 Phase 8 / Phase 9 / Phase 10A 任何正式数据；
 *   - 不得把 shadowOrdinalCode 当作正式 Close 或国家排名；
 *   - 联合状态是描述性结构分类，不是因果模型、福利判断或正式发展指数。
 */
import { readFileSync } from "node:fs";
import {
  COUNTRIES,
  YEAR_START,
  YEAR_END,
  computeLaborProductivityGrowth,
  impliedEmploymentGrowth,
  loadGdpGrowth,
  type StagedLaborProductivityRecord,
} from "../phase10/laborProductivity.js";

export const PHASE10B_SCHEMA_VERSION = "1.0.0";

/**
 * 影子显示代码（shadowOrdinalCode / shadowDisplayCode）的边界说明。
 * 该数值仅用于可视化映射（颜色、时间带、排序、状态标签），不构成连续经济量、
 * 不代表状态间距离严格相等，也绝不参与求平均、累计、趋势回归、评分或正式 K 线运算。
 */
export const SHADOW_ORDINAL_CODE_BOUNDARY = {
  technicalVisualizationOnly: true,
  arithmeticUseAllowed: false,
  formalKlineUseAllowed: false,
  note:
    "A/B/C/D 是类别型状态，不是有严格等距关系的连续变量；B(+1) 与 C(-1) 是两种不同的结构，" +
    "不能仅凭 +1 与 -1 断言绝对优劣。该代码仅用于图表排序、颜色映射、时间带绘制与状态标签展示。",
} as const;

/** 纯浮点机器误差阈值：仅用于消除 abs(value) < EPS 的浮点噪声，不得把真实增长归零。 */
export const MACHINE_EPSILON = 1e-9;

export type StateCode = "A" | "B" | "C" | "D";

export interface StateMeta {
  code: StateCode;
  nameZh: string;
  nameEn: string;
  /**
   * 影子显示代码（shadowDisplayCode）：A=+2, B=+1, C=-1, D=-2。
   * 仅用于可视化映射（颜色 / 排序 / 时间带 / 状态标签），不参与求平均、累计、趋势回归、
   * 评分或正式 K 线运算；A/B/C/D 是类别而非严格等距连续变量，B 与 C 非绝对优劣。
   */
  shadowOrdinalCode: number;
  classificationRule: string;
  interpretation: string;
}

export const STATE_META: Record<StateCode, StateMeta> = {
  A: {
    code: "A",
    nameZh: "广义扩张",
    nameEn: "Broad-Based Expansion",
    shadowOrdinalCode: 2,
    classificationRule: "gdpGrowth > 0 AND laborProductivityGrowth > 0",
    interpretation:
      "总产出与每名就业人员产出同步增长。注意：这不等于所有居民普遍受益，也不等于就业一定增长。",
  },
  B: {
    code: "B",
    nameZh: "投入或就业扩张型增长",
    nameEn: "Input- or Employment-Led Expansion",
    shadowOrdinalCode: 1,
    classificationRule: "gdpGrowth > 0 AND laborProductivityGrowth <= 0",
    interpretation:
      "总产出增长，但每名就业人员产出未同步增长。与就业扩张、劳动投入/工时变化、低生产率岗位扩张、产业结构变化或资本/资源投入拉动等机制相容；不得据此断言增长一定由就业扩张驱动。",
  },
  C: {
    code: "C",
    nameZh: "生产率上升型收缩",
    nameEn: "Productivity-Up Contraction",
    shadowOrdinalCode: -1,
    classificationRule: "gdpGrowth <= 0 AND laborProductivityGrowth > 0",
    interpretation:
      "GDP 收缩，但每名就业人员 GDP 上升。与就业人数下降、岗位构成变化、低生产率岗位退出、行业重组或危机期选择效应等机制相容；不得据此断言揭示了低生产率岗位退出，也不得解释为技术效率改善。",
  },
  D: {
    code: "D",
    nameZh: "广义收缩",
    nameEn: "Broad-Based Contraction",
    shadowOrdinalCode: -2,
    classificationRule: "gdpGrowth <= 0 AND laborProductivityGrowth <= 0",
    interpretation:
      "总产出与每名就业人员产出同时恶化。通常比单看 GDP 负增长给出更强的动能恶化信号。",
  },
};

/** 状态顺序（用于确定性 tie-break 与矩阵索引）。 */
export const STATE_ORDER: StateCode[] = ["A", "B", "C", "D"];

function norm(v: number): number {
  return Math.abs(v) < MACHINE_EPSILON ? 0 : v;
}

/**
 * 由 gdpGrowth 与 laborProductivityGrowth 两信号决定联合状态。
 * 隐含就业增长不参与分类。
 */
export function classifyJointState(gdpGrowthPct: number, laborProductivityGrowthPct: number): StateCode {
  const g = norm(gdpGrowthPct);
  const l = norm(laborProductivityGrowthPct);
  if (g > 0 && l > 0) return "A";
  if (g > 0 && l <= 0) return "B";
  if (g <= 0 && l > 0) return "C";
  return "D";
}

export interface JointStateRecord {
  schemaVersion: string;
  country: string;
  year: number;
  gdpGrowth: number;
  laborProductivityGrowth: number;
  impliedEmploymentGrowth: number | null;
  stateCode: StateCode;
  stateNameZh: string;
  stateNameEn: string;
  /** 影子显示代码（见 SHADOW_ORDINAL_CODE_BOUNDARY）：仅用于可视化映射，不参与算术/正式 K 线运算。 */
  shadowOrdinalCode: number;
  classificationRule: string;
  interpretation: string;
  sourceReferences: {
    gdpGrowth: string;
    laborProductivity: string;
  };
  generatedAt: string;
}

export interface CountrySummary {
  country: string;
  ACount: number;
  BCount: number;
  CCount: number;
  DCount: number;
  divergenceCount: number; // B + C（GDP 与劳动生产率方向背离）
  /** 相邻年份配对总数 = 记录数 − 1 = 23 − 1 = 22。注意：这是固定存在的配对数量，不是实际状态变化次数。 */
  transitionObservationCount: number;
  /**
   * 兼容别名：语义与 transitionObservationCount 完全相同（相邻年份配对总数），
   * 不代表实际发生了 22 次状态切换。正式研究请使用下方 stateChangeCount / statePersistenceCount。
   */
  transitionCount: number;
  /** 相邻年份 stateCode 不相等的次数（真实状态变化次数）。 */
  stateChangeCount: number;
  /** 相邻年份 stateCode 相等的次数（状态持续次数）。 */
  statePersistenceCount: number;
  /** statePersistenceCount / transitionObservationCount。 */
  statePersistenceRate: number;
  longestRun: number; // 最长连续同状态年数
  dominantState: StateCode;
}

export interface TransitionSequence {
  country: string;
  transitions: Array<{ fromYear: number; toYear: number; from: StateCode; to: StateCode }>;
}

export interface CrisisWindowResult {
  key: string;
  label: string;
  perCountry: Array<{
    country: string;
    sequence: Array<{ year: number; stateCode: StateCode; gdpGrowth: number; laborProductivityGrowth: number }>;
  }>;
}

export interface JointStateSummary {
  recordCount: number;
  countrySummaries: CountrySummary[];
  pooledStateCounts: Record<StateCode, number>;
  pooledTransitionMatrix: Record<StateCode, Record<StateCode, number>>;
  keyDivergenceYears: Array<{
    country: string;
    year: number;
    stateCode: StateCode;
    gdpGrowth: number;
    laborProductivityGrowth: number;
    impliedEmploymentGrowth: number | null;
  }>;
  crisisWindowFindings: CrisisWindowResult[];
  /** 影子显示代码的严格边界说明（见 SHADOW_ORDINAL_CODE_BOUNDARY）。 */
  shadowOrdinalCodeBoundary: typeof SHADOW_ORDINAL_CODE_BOUNDARY;
}

export interface BuildJointStateArgs {
  stagedPath: string;
  curatedPath: string;
  generatedAt?: string;
}

const GDP_SOURCE_REFERENCE =
  "World Bank WDI API: indicator NY.GDP.MKTP.KD.ZG (GDP growth, annual %), curated at data/real/curated/curated.json (Phase 8)";
const LP_SOURCE_REFERENCE =
  "World Bank WDI API: indicator SL.GDP.PCAP.EM.KD (GDP per person employed, constant 2021 PPP $), staged at data/phase10/staged/laborProductivity.json (Phase 10A)";

function buildLpLookup(staged: StagedLaborProductivityRecord[]): Record<string, Record<number, number>> {
  const growth = computeLaborProductivityGrowth(staged);
  const byCY: Record<string, Record<number, number>> = {};
  for (const g of growth) {
    (byCY[g.country] ??= {})[g.year] = g.growthPct;
  }
  return byCY;
}

function longestRunOf(records: JointStateRecord[]): number {
  if (records.length === 0) return 0;
  let best = 1;
  let cur = 1;
  for (let i = 1; i < records.length; i++) {
    if (records[i].stateCode === records[i - 1].stateCode) {
      cur += 1;
      if (cur > best) best = cur;
    } else {
      cur = 1;
    }
  }
  return best;
}

function dominantStateOf(counts: { A: number; B: number; C: number; D: number }): StateCode {
  let best: StateCode = "A";
  let bestCount = -1;
  for (const code of STATE_ORDER) {
    const c = counts[code];
    if (c > bestCount) {
      bestCount = c;
      best = code;
    }
  }
  return best;
}

export function buildJointState(args: BuildJointStateArgs): {
  records: JointStateRecord[];
  summary: JointStateSummary;
} {
  const staged = JSON.parse(readFileSync(args.stagedPath, "utf8")) as StagedLaborProductivityRecord[];
  const lpByCY = buildLpLookup(staged);
  const gdp = loadGdpGrowth(args.curatedPath);
  const generatedAt = args.generatedAt ?? new Date().toISOString().slice(0, 10);

  const records: JointStateRecord[] = [];
  for (const c of COUNTRIES) {
    for (let y = YEAR_START + 1; y <= YEAR_END; y++) {
      const gdpV = gdp[c]?.[String(y)];
      const lpV = lpByCY[c]?.[y];
      if (gdpV == null || lpV == null) continue;
      const stateCode = classifyJointState(gdpV, lpV);
      const meta = STATE_META[stateCode];
      const impl = impliedEmploymentGrowth(gdpV, lpV);
      records.push({
        schemaVersion: PHASE10B_SCHEMA_VERSION,
        country: c,
        year: y,
        gdpGrowth: gdpV,
        laborProductivityGrowth: lpV,
        impliedEmploymentGrowth: impl,
        stateCode,
        stateNameZh: meta.nameZh,
        stateNameEn: meta.nameEn,
        shadowOrdinalCode: meta.shadowOrdinalCode,
        classificationRule: meta.classificationRule,
        interpretation: meta.interpretation,
        sourceReferences: {
          gdpGrowth: GDP_SOURCE_REFERENCE,
          laborProductivity: LP_SOURCE_REFERENCE,
        },
        generatedAt,
      });
    }
  }

  records.sort((a, b) => (a.country < b.country ? -1 : a.country > b.country ? 1 : a.year - b.year));

  // 国家汇总
  const countrySummaries: CountrySummary[] = [];
  const pooledStateCounts: Record<StateCode, number> = { A: 0, B: 0, C: 0, D: 0 };
  const pooledMatrix: Record<StateCode, Record<StateCode, number>> = {
    A: { A: 0, B: 0, C: 0, D: 0 },
    B: { A: 0, B: 0, C: 0, D: 0 },
    C: { A: 0, B: 0, C: 0, D: 0 },
    D: { A: 0, B: 0, C: 0, D: 0 },
  };

  for (const c of COUNTRIES) {
    const recs = records.filter((r) => r.country === c).sort((a, b) => a.year - b.year);
    const counts = { A: 0, B: 0, C: 0, D: 0 };
    for (const r of recs) counts[r.stateCode] += 1;
    const divergenceCount = counts.B + counts.C;
    const transitionObservationCount = recs.length - 1;
    let stateChangeCount = 0;
    let statePersistenceCount = 0;
    for (let i = 1; i < recs.length; i++) {
      pooledMatrix[recs[i - 1].stateCode][recs[i].stateCode] += 1;
      if (recs[i].stateCode !== recs[i - 1].stateCode) stateChangeCount += 1;
      else statePersistenceCount += 1;
    }
    const statePersistenceRate =
      transitionObservationCount > 0 ? statePersistenceCount / transitionObservationCount : 0;
    countrySummaries.push({
      country: c,
      ACount: counts.A,
      BCount: counts.B,
      CCount: counts.C,
      DCount: counts.D,
      divergenceCount,
      transitionObservationCount,
      transitionCount: transitionObservationCount, // 兼容别名，语义相同
      stateChangeCount,
      statePersistenceCount,
      statePersistenceRate,
      longestRun: longestRunOf(recs),
      dominantState: dominantStateOf(counts),
    });
    for (const code of STATE_ORDER) pooledStateCounts[code] += counts[code];
  }

  // 方向背离年份（B / C）
  const keyDivergenceYears = records
    .filter((r) => r.stateCode === "B" || r.stateCode === "C")
    .map((r) => ({
      country: r.country,
      year: r.year,
      stateCode: r.stateCode,
      gdpGrowth: r.gdpGrowth,
      laborProductivityGrowth: r.laborProductivityGrowth,
      impliedEmploymentGrowth: r.impliedEmploymentGrowth,
    }))
    .sort((a, b) =>
      a.country < b.country ? -1 : a.country > b.country ? 1 : a.year - b.year,
    );

  // 危机窗口
  const crisisWindowFindings = buildCrisisWindows(records);

  const summary: JointStateSummary = {
    recordCount: records.length,
    countrySummaries,
    pooledStateCounts,
    pooledTransitionMatrix: pooledMatrix,
    keyDivergenceYears,
    crisisWindowFindings,
    shadowOrdinalCodeBoundary: SHADOW_ORDINAL_CODE_BOUNDARY,
  };

  return { records, summary };
}

function buildCrisisWindows(records: JointStateRecord[]): CrisisWindowResult[] {
  const windows: Array<{ key: string; label: string; countries: string[]; start: number; end: number }> = [
    { key: "gfc_2008_2009", label: "2008–2009 全球金融危机", countries: [...COUNTRIES], start: 2008, end: 2009 },
    { key: "recovery_2010_2012", label: "2010–2012 恢复期", countries: [...COUNTRIES], start: 2010, end: 2012 },
    { key: "covid_2020", label: "2020 疫情", countries: [...COUNTRIES], start: 2020, end: 2020 },
    { key: "recovery_2021_2023", label: "2021–2023 恢复期", countries: [...COUNTRIES], start: 2021, end: 2023 },
    { key: "chn_2007_2009", label: "中国 2007–2009", countries: ["CHN"], start: 2007, end: 2009 },
    { key: "chn_2014_2016", label: "中国 2014–2016", countries: ["CHN"], start: 2014, end: 2016 },
    { key: "chn_2020_2023", label: "中国 2020–2023", countries: ["CHN"], start: 2020, end: 2023 },
    { key: "usa_2008_2010", label: "美国 2008–2010", countries: ["USA"], start: 2008, end: 2010 },
    { key: "usa_2020_2022", label: "美国 2020–2022", countries: ["USA"], start: 2020, end: 2022 },
    { key: "jpn_2008_2012", label: "日本 2008–2012", countries: ["JPN"], start: 2008, end: 2012 },
    { key: "jpn_2019_2021", label: "日本 2019–2021", countries: ["JPN"], start: 2019, end: 2021 },
    { key: "ind_2008_2010", label: "印度 2008–2010", countries: ["IND"], start: 2008, end: 2010 },
    { key: "ind_2016_2018", label: "印度 2016–2018", countries: ["IND"], start: 2016, end: 2018 },
    { key: "ind_2020_2023", label: "印度 2020–2023", countries: ["IND"], start: 2020, end: 2023 },
  ];

  const byCY = new Map<string, JointStateRecord>();
  for (const r of records) byCY.set(`${r.country}:${r.year}`, r);

  return windows.map((w) => ({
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
      return { country: c, sequence };
    }),
  }));
}
