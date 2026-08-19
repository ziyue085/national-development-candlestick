/**
 * Phase 10A — 第二批高解释力指标：劳动生产率（laborProductivity）。
 *
 * 数据源：World Bank WDI，指标 SL.GDP.PCAP.EM.KD
 *   "GDP per person employed (constant 2021 PPP $)"   ← 官方元数据核实（2026-07-01 最后更新）
 *   定义 = 实际 GDP / 就业人数，是劳动生产率的常用代理（效率维度）。
 *   注意：这是"每名就业人员 GDP"，不是"每小时劳动生产率（GDP per hour worked）"。
 *
 * 本模块只做"解析 + 标准化 + 派生研究量"，公式透明、可复现：
 *   - 标准化记录：忠实于 WDI 原始水平值（PPP$ / 每人雇员）。
 *   - 派生劳动生产率增长率（laborProductivityGrowth）：水平值的同比 % 变化，
 *     用于动能（momentum）层分析，对照现有 gdpGrowth。
 *   - 会计分解（乘法恒等式，非因果）：
 *       1 + g(GDP) = (1 + g(GDP/就业)) × (1 + g(就业))
 *       → 隐含就业增长 = (1 + gdpGrowth) / (1 + laborProductivityGrowth) − 1
 *     直接回答候选 A 的研究问题：增长来自效率提升，还是劳动投入堆积？
 *     （低增长近似 additiveGrowthResidual = gdpGrowth − laborProductivityGrowth 仅作辅助参照，
 *       不可称为"就业贡献"，亦不可当作精确隐含就业增长。）
 *
 * 禁止：不得修改 Phase 8 / Phase 9 任何正式数据；不得声明任何来源"胜出"；
 * 不纳入 NDRI / 排名；shadow 系列仅作为影子指标，不覆盖 Phase 8 K 线。
 */
import { readFileSync } from "node:fs";

export const PHASE10_SCHEMA_VERSION = "1.0.0";

export const COUNTRIES = ["CHN", "USA", "JPN", "IND"] as const;
export type Country = (typeof COUNTRIES)[number];

export const YEAR_START = 2000;
export const YEAR_END = 2023;
export const THEORETICAL_RECORD_COUNT = COUNTRIES.length * (YEAR_END - YEAR_START + 1); // 96

/** §九 正式指标定义。元数据以 WDI 官方 API 响应为准（2026-07-01 最后更新）。 */
export const LABOR_PRODUCTIVITY_DEFINITION = {
  canonicalIndicatorId: "laborProductivity",
  displayNameZh: "劳动生产率（每人雇员实际产出）",
  displayNameEn: "Labor productivity (GDP per person employed)",
  sourceId: "WORLD_BANK_WDI",
  sourceIndicatorCode: "SL.GDP.PCAP.EM.KD",
  officialIndicatorName: "GDP per person employed (constant 2021 PPP $)",
  unit: "constant 2021 PPP international dollars per person employed",
  priceOrPppBase: "constant 2021 PPP $",
  sourceMetadataReference:
    "World Bank WDI indicator metadata for SL.GDP.PCAP.EM.KD (lastupdated 2026-07-01), cached at data/phase10/raw/candidateA_laborProductivity.json; live: https://api.worldbank.org/v2/indicator/SL.GDP.PCAP.EM.KD?format=json",
  frequency: "annual",
  timeBasis: "calendarYear",
  directionality: "higherIsBetter",
  canBeNegative: false,
  economicMeaning:
    "实际 GDP 除以就业人数，衡量每个就业者创造的实际产出。是'增长质量/增长来源'的核心代理：它剥离了劳动投入规模，只反映效率。注意：这是每名就业人员 GDP（GDP per person employed），并非每小时劳动生产率（GDP per hour worked）。",
  developmentLayer: "momentum" as const,
  interpretation:
    "本指标原始为水平序列（PPP$ / 每人雇员）。其年度同比增长率（laborProductivityGrowth）进入动能层：用于判断 GDP 增长中效率分量与隐含就业扩张分量的相对大小（乘法恒等式，非因果）。",
  knownLimitations: [
    "WDI 该序列为 World Bank 基于 ILO/UN/IMF/OECD 等外部数据库的'staff estimates'，非各国统计局原始报送。",
    "基期为 constant 2021 PPP$，跨国可比，但与各国本币不变价口径不同，不可与各国名义指标直接混用；PPP 基期每数年重估（rebasing），历史值会随新版修订。",
    "GDP per person employed 以'就业人数'为分母（非工时）：未计工时变化、就业构成变化（如高龄/兼职占比）、危机期低生产率岗位先退出造成的'幸存者偏差'。因此'每名就业人员 GDP 上升'≠真正的'技术进步带来的效率提升'。",
    "水平序列本身高度趋势化、跨国量级差异巨大（如 USA 约为 IND 的 5–6 倍），跨国直接比较水平无意义，须用增长率或指数化。",
  ],
} as const;

export interface RawWbObservation {
  indicator?: { id: string; value: string };
  country?: { id: string; value: string };
  countryiso3code: string;
  date: string;
  value: number | null;
  unit?: string;
  obs_status?: string;
  decimal?: number;
}

/** World Bank API 返回的 [meta, observations[]] 信封。 */
export type RawWbResponse = [unknown, RawWbObservation[]?] & { length: number };

export interface StagedLaborProductivityRecord {
  schemaVersion: string;
  sourceId: string;
  sourceIndicatorCode: string;
  canonicalIndicatorId: string;
  country: string;
  year: number;
  value: number;
  unit: string;
  frequency: string;
  timeBasis: string;
  sourceReference: string;
  retrievedAt: string;
  status: string;
}

export interface GrowthPoint {
  country: string;
  year: number;
  growthPct: number;
}

export interface CountryCoverage {
  country: string;
  records: number;
  missingYears: number[];
  duplicates: number;
}

export interface LevelDescriptive {
  country: string;
  min: number;
  max: number;
  mean: number;
  firstYearValue: number;
  lastYearValue: number;
  cumulativeMultiple: number; // last / first
}

export interface GrowthDescriptive {
  country: string;
  meanGrowth: number;
  minGrowth: number;
  maxGrowth: number;
  stdGrowth: number;
  negativeYears: number[];
}

export interface RelationshipRow {
  country: string;
  pearsonCorrelation: number | null;
  n: number;
  note: string;
}

export interface DecompositionYearRow {
  country: string;
  year: number;
  gdpGrowth: number;
  laborProductivityGrowth: number;
  impliedEmploymentGrowth: number | null; // 乘法恒等式精确值（百分比）；lp=−100% 时为 null
  additiveGrowthResidual: number; // gdp − lp（低增长近似，百分比）
  calculationStatus: "ok" | "invalidDenominator";
}

export interface DecompositionRow {
  country: string;
  decompositionMethod: "multiplicativeAccountingIdentity";
  meanGdpGrowth: number;
  meanLaborProductivityGrowth: number;
  meanImpliedEmploymentGrowth: number; // 逐年乘法隐含就业增长的算术平均（百分比，基于有效年份）；非"均值构成的恒等式"
  meanAdditiveGrowthResidual: number; // 低增长近似均值（gdp − lp），辅助参照；不可称为就业贡献
  efficiencyLedYears: number; // 劳动生产率增长 ≥ 隐含就业增长 的年份数（有效年）
  employmentLedYears: number;
  invalidDenominatorYears: number; // lp=−100% 年数
  totalYears: number;
  calculationStatus: "ok" | "partialInvalidDenominator";
}

export interface CrisisRow {
  country: string;
  gfc2009LaborProductivityGrowth: number | null;
  gfc2009GdpGrowth: number | null;
  covid2020LaborProductivityGrowth: number | null;
  covid2020GdpGrowth: number | null;
}

export interface ShadowIndicatorSeries {
  canonicalIndicatorId: string;
  displayNameZh: string;
  unit: string;
  frequency: string;
  timeBasis: string;
  points: GrowthPoint[];
}

export interface ResearchSummary {
  indicator: typeof LABOR_PRODUCTIVITY_DEFINITION;
  generatedAt: string;
  dataAccess: {
    sourceId: string;
    sourceIndicatorCode: string;
    retrievedAt: string;
    sourceReference: string;
    rawFile: string;
    coverageTheoretical: number;
    coverageActual: number;
  };
  coverage: CountryCoverage[];
  coverageTotals: { theoretical: number; actual: number; missing: number; duplicates: number };
  levelDescriptive: LevelDescriptive[];
  growthDescriptive: GrowthDescriptive[];
  relationshipWithGdpGrowth: RelationshipRow[];
  decomposition: DecompositionRow[];
  decompositionByYear: DecompositionYearRow[];
  /** §四：长期均值说明。各年度均值分别独立报告，不构成精确加法恒等式。 */
  meanRelationshipNote: string;
  crisisBehavior: CrisisRow[];
  shadowIndicatorSeries: ShadowIndicatorSeries;
  klineValue: {
    recommendedLayer: string;
    asShadowOnly: boolean;
    couldChangeGdpOnlyTrend: boolean;
    rationale: string;
  };
  knownLimitations: string[];
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

/**
 * 乘法恒等式精确解：1 + g(GDP) = (1 + g(LP)) × (1 + g(就业))
 *   → 隐含就业增长 = (1 + gdpGrowth) / (1 + laborProductivityGrowth) − 1
 * 入参为百分比（如 5 表示 5%），返回比率（如 0.01941748）；乘 100 得百分比。
 * 边界：laborProductivityGrowth = −100% 时分母为 0 → 返回 null（计算状态 invalidDenominator）。
 * 缺失/NaN 入参一律返回 null，绝不静默补 0。
 */
export function impliedEmploymentGrowth(
  gdpGrowthPct: number,
  laborProductivityGrowthPct: number,
): number | null {
  if (
    gdpGrowthPct == null ||
    laborProductivityGrowthPct == null ||
    Number.isNaN(gdpGrowthPct) ||
    Number.isNaN(laborProductivityGrowthPct)
  ) {
    return null;
  }
  const lpRatio = laborProductivityGrowthPct / 100;
  if (lpRatio <= -1) return null; // 分母为 0 或负：无定义
  const gdpRatio = gdpGrowthPct / 100;
  return (1 + gdpRatio) / (1 + lpRatio) - 1;
}

/** 低增长近似残差（仅辅助参照，不可称为"就业贡献"，亦不可当作精确隐含就业增长）。 */
export function additiveGrowthResidual(gdpGrowthPct: number, laborProductivityGrowthPct: number): number {
  return gdpGrowthPct - laborProductivityGrowthPct;
}

/** 将 WDI 原始响应解析为标准化记录（仅保留 4 国 2000–2023 且 value 非空）。 */
export function parseRawToStaged(
  raw: RawWbResponse,
  opts: { sourceReference: string; retrievedAt: string },
): StagedLaborProductivityRecord[] {
  const obs = raw[1] ?? [];
  const recs: StagedLaborProductivityRecord[] = [];
  const seen = new Set<string>();
  for (const o of obs) {
    if (o.value == null || Number.isNaN(o.value)) continue;
    if (!COUNTRIES.includes(o.countryiso3code as Country)) continue;
    const y = parseInt(o.date, 10);
    if (Number.isNaN(y) || y < YEAR_START || y > YEAR_END) continue;
    const key = `${o.countryiso3code}-${y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    recs.push({
      schemaVersion: PHASE10_SCHEMA_VERSION,
      sourceId: LABOR_PRODUCTIVITY_DEFINITION.sourceId,
      sourceIndicatorCode: LABOR_PRODUCTIVITY_DEFINITION.sourceIndicatorCode,
      canonicalIndicatorId: LABOR_PRODUCTIVITY_DEFINITION.canonicalIndicatorId,
      country: o.countryiso3code,
      year: y,
      value: round2(Number(o.value)),
      unit: LABOR_PRODUCTIVITY_DEFINITION.unit,
      frequency: LABOR_PRODUCTIVITY_DEFINITION.frequency,
      timeBasis: LABOR_PRODUCTIVITY_DEFINITION.timeBasis,
      sourceReference: opts.sourceReference,
      retrievedAt: opts.retrievedAt,
      status: "officialUnspecified",
    });
  }
  recs.sort((a, b) => a.country.localeCompare(b.country) || a.year - b.year);
  return recs;
}

/** 由标准化水平记录派生劳动生产率同比增长率（2001–2023）。 */
export function computeLaborProductivityGrowth(staged: StagedLaborProductivityRecord[]): GrowthPoint[] {
  const byc: Record<string, Record<number, number>> = {};
  for (const r of staged) {
    (byc[r.country] ??= {})[r.year] = r.value;
  }
  const out: GrowthPoint[] = [];
  for (const c of COUNTRIES) {
    const yrs = Object.keys(byc[c] ?? {})
      .map(Number)
      .sort((a, b) => a - b);
    for (let i = 1; i < yrs.length; i++) {
      const prev = byc[c][yrs[i - 1]];
      const cur = byc[c][yrs[i]];
      // 缺失或 NaN 一律跳过（绝不静默补 0）；分母为 0 也跳过（避免 Infinity）。
      if (prev == null || cur == null || Number.isNaN(prev) || Number.isNaN(cur) || prev === 0) {
        continue;
      }
      out.push({ country: c, year: yrs[i], growthPct: round2((cur / prev - 1) * 100) });
    }
  }
  out.sort((a, b) => a.country.localeCompare(b.country) || a.year - b.year);
  return out;
}

function pearson(a: number[], b: number[]): number | null {
  const n = Math.min(a.length, b.length);
  if (n < 3) return null;
  const ma = a.reduce((s, x) => s + x, 0) / n;
  const mb = b.reduce((s, x) => s + x, 0) / n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    const xa = a[i] - ma;
    const xb = b[i] - mb;
    num += xa * xb;
    da += xa * xa;
    db += xb * xb;
  }
  if (da === 0 || db === 0) return null;
  return round2(num / Math.sqrt(da * db));
}

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : NaN;
}
function std(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.round(Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / xs.length) * 100) / 100;
}

/** 载入 Phase 8 curated 的 gdpGrowth，返回 country -> year -> value。 */
export function loadGdpGrowth(curPath: string): Record<string, Record<string, number>> {
  const raw = JSON.parse(readFileSync(curPath, "utf8"));
  const g = raw.gdpGrowth ?? {};
  const out: Record<string, Record<string, number>> = {};
  for (const c of Object.keys(g)) {
    out[c] = {};
    for (const y of Object.keys(g[c])) {
      const v = g[c][y]?.value;
      if (typeof v === "number") out[c][y] = v;
    }
  }
  return out;
}

/** 组装研究汇总（覆盖、描述统计、与 GDP 增长关系、会计分解、危机行为、影子序列）。 */
export function buildResearchSummary(args: {
  staged: StagedLaborProductivityRecord[];
  gdpGrowth: Record<string, Record<string, number>>;
  generatedAt: string;
  sourceReference: string;
  rawFile: string;
}): ResearchSummary {
  const { staged, gdpGrowth, generatedAt, sourceReference, rawFile } = args;
  const D = LABOR_PRODUCTIVITY_DEFINITION;

  // 覆盖
  const coverage: CountryCoverage[] = [];
  let totalDuplicates = 0;
  let totalMissing = 0;
  for (const c of COUNTRIES) {
    const years = staged.filter((r) => r.country === c).map((r) => r.year);
    const dup = years.length - new Set(years).size;
    totalDuplicates += dup;
    const missing: number[] = [];
    for (let y = YEAR_START; y <= YEAR_END; y++) {
      if (!years.includes(y)) missing.push(y);
    }
    totalMissing += missing.length;
    coverage.push({ country: c, records: years.length, missingYears: missing, duplicates: dup });
  }

  // 水平描述
  const levelDescriptive: LevelDescriptive[] = COUNTRIES.map((c) => {
    const vals = staged
      .filter((r) => r.country === c)
      .sort((a, b) => a.year - b.year)
      .map((r) => r.value);
    const first = vals[0];
    const last = vals[vals.length - 1];
    return {
      country: c,
      min: round2(Math.min(...vals)),
      max: round2(Math.max(...vals)),
      mean: round2(mean(vals)),
      firstYearValue: first,
      lastYearValue: last,
      cumulativeMultiple: round2(last / first),
    };
  });

  // 增长率描述
  const growth = computeLaborProductivityGrowth(staged);
  const growthByC: Record<string, number[]> = {};
  const growthYearByC: Record<string, Record<number, number>> = {};
  for (const g of growth) {
    (growthByC[g.country] ??= []).push(g.growthPct);
    (growthYearByC[g.country] ??= {})[g.year] = g.growthPct;
  }
  const growthDescriptive: GrowthDescriptive[] = COUNTRIES.map((c) => {
    const xs = growthByC[c] ?? [];
    const neg = (growthYearByC[c] ?? {});
    return {
      country: c,
      meanGrowth: round2(mean(xs)),
      minGrowth: round2(Math.min(...xs)),
      maxGrowth: round2(Math.max(...xs)),
      stdGrowth: std(xs),
      negativeYears: Object.keys(neg)
        .map(Number)
        .filter((y) => neg[y] < 0)
        .sort((a, b) => a - b),
    };
  });

  // 与 gdpGrowth 关系（2001–2023 同比口径对齐）
  const relationshipWithGdpGrowth: RelationshipRow[] = COUNTRIES.map((c) => {
    const years = Object.keys(growthYearByC[c] ?? {})
      .map(Number)
      .sort((a, b) => a - b);
    const lp: number[] = [];
    const gd: number[] = [];
    for (const y of years) {
      const gv = gdpGrowth[c]?.[String(y)];
      if (gv == null) continue;
      lp.push(growthYearByC[c][y]);
      gd.push(gv);
    }
    const r = pearson(lp, gd);
    return {
      country: c,
      pearsonCorrelation: r,
      n: lp.length,
      note:
        r == null
          ? "样本不足"
          : r >= 0.7
            ? "高度同向，劳动生产率增长与 GDP 增长同步性强"
            : r >= 0.4
              ? "中度同向"
              : "弱同向或分化，暗示两序列在部分年份由不同力量驱动",
    };
  });

  // 会计分解（乘法恒等式，非因果）：
  //   1 + g(GDP) = (1 + g(LP)) × (1 + g(就业))  →  隐含就业增长 = (1+gdp)/(1+lp) − 1
  // 同时保留低增长近似残差 additiveGrowthResidual = gdp − lp（仅辅助参照）。
  const decompositionByYear: DecompositionYearRow[] = [];
  const decomposition: DecompositionRow[] = COUNTRIES.map((c) => {
    const years = Object.keys(growthYearByC[c] ?? {})
      .map(Number)
      .sort((a, b) => a - b);
    let mg = 0;
    let mlp = 0;
    let meSum = 0; // 精确乘法隐含就业增长（比率×100）累加，仅有效年
    let mResid = 0; // 低增长近似残差累加
    let eff = 0;
    let emp = 0;
    let invalid = 0;
    let nValid = 0;
    let n = 0;
    for (const y of years) {
      const gv = gdpGrowth[c]?.[String(y)];
      const lpv = growthYearByC[c][y];
      if (gv == null) continue;
      n++;
      mg += gv;
      mlp += lpv;
      const resid = additiveGrowthResidual(gv, lpv);
      mResid += resid;
      const imp = impliedEmploymentGrowth(gv, lpv);
      if (imp === null) {
        invalid++;
      } else {
        meSum += imp * 100;
        nValid++;
        if (lpv >= imp * 100) eff++;
        else emp++;
      }
      decompositionByYear.push({
        country: c,
        year: y,
        gdpGrowth: round6(gv),
        laborProductivityGrowth: round6(lpv),
        impliedEmploymentGrowth: imp === null ? null : round6(imp * 100),
        additiveGrowthResidual: round6(resid),
        calculationStatus: imp === null ? ("invalidDenominator" as const) : ("ok" as const),
      });
    }
    const denom = nValid > 0 ? nValid : n;
    return {
      country: c,
      decompositionMethod: "multiplicativeAccountingIdentity" as const,
      meanGdpGrowth: round6(mg / n),
      meanLaborProductivityGrowth: round6(mlp / n),
      meanImpliedEmploymentGrowth: round6(meSum / denom),
      meanAdditiveGrowthResidual: round6(mResid / n),
      efficiencyLedYears: eff,
      employmentLedYears: emp,
      invalidDenominatorYears: invalid,
      totalYears: n,
      calculationStatus: invalid > 0 ? ("partialInvalidDenominator" as const) : ("ok" as const),
    };
  });

  // 危机行为
  const crisisBehavior: CrisisRow[] = COUNTRIES.map((c) => {
    const g = (y: number) => gdpGrowth[c]?.[String(y)] ?? null;
    const lp = (y: number) => growthYearByC[c]?.[y] ?? null;
    return {
      country: c,
      gfc2009LaborProductivityGrowth: lp(2009),
      gfc2009GdpGrowth: g(2009),
      covid2020LaborProductivityGrowth: lp(2020),
      covid2020GdpGrowth: g(2020),
    };
  });

  const shadowIndicatorSeries: ShadowIndicatorSeries = {
    canonicalIndicatorId: "laborProductivityGrowth",
    displayNameZh: "劳动生产率同比增长率",
    unit: "percent",
    frequency: "annual",
    timeBasis: "calendarYear",
    points: growth,
  };

  return {
    indicator: D,
    generatedAt,
    dataAccess: {
      sourceId: D.sourceId,
      sourceIndicatorCode: D.sourceIndicatorCode,
      retrievedAt: staged[0]?.retrievedAt ?? generatedAt,
      sourceReference,
      rawFile,
      coverageTheoretical: THEORETICAL_RECORD_COUNT,
      coverageActual: staged.length,
    },
    coverage,
    coverageTotals: {
      theoretical: THEORETICAL_RECORD_COUNT,
      actual: staged.length,
      missing: totalMissing,
      duplicates: totalDuplicates,
    },
    levelDescriptive,
    growthDescriptive,
    relationshipWithGdpGrowth,
    decomposition,
    decompositionByYear,
    meanRelationshipNote:
      "Annual arithmetic means (meanGdpGrowth, meanLaborProductivityGrowth, meanImpliedEmploymentGrowth, meanAdditiveGrowthResidual) are reported separately per country and do not form an exact additive identity. The multiplicative accounting identity holds only per country-year: 1 + gdpGrowth_t = (1 + laborProductivityGrowth_t) × (1 + impliedEmploymentGrowth_t). The arithmetic mean of non-linear yearly values is not equal to applying the identity to the means; the three long-run means are not an exact additive decomposition.",
    crisisBehavior,
    shadowIndicatorSeries,
    klineValue: {
      recommendedLayer: D.developmentLayer,
      asShadowOnly: true,
      couldChangeGdpOnlyTrend: true,
      rationale:
        "劳动生产增长率与 GDP 增长高度同向但量级与波动结构不同：危机年份（2009、2020）二者均下滑，但劳动生产率的减速幅度、反弹节奏与 GDP 增长存在年份级差异，可能修正'仅看 GDP 增长'对恢复动能的判断。故建议先作为影子指标进入动能层，不直接修改正式 K 线。",
    },
    knownLimitations: [...D.knownLimitations],
  };
}
