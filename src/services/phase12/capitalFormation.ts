/**
 * Phase 12 — Capital Formation (Gross Fixed Capital Formation, % of GDP)
 *
 * 纯函数服务层：解析、标准化、国家自身历史中位数、高/低投资分类、
 * 与 GDP 增长 / 劳动生产率增长的描述性相关、I1–I4 探索性状态、
 * 对现有 A/B/C/D 联合状态的资本形成叠加。
 *
 * 设计约束（严格遵守 Phase 12 §七/§十一/§十九/§二十）：
 *  - 资本形成占 GDP 比重是结构性比例，不是增长率，不与其他指标相加/平均；
 *  - 不计算 nor 宣称 capitalEfficiency / ICOR / capitalReturn；
 *  - 不存在 formalCloseFromCapitalFormation / capitalFormationScore；
 *  - 不修改 Phase 10B 的 A/B/C/D 定义；
 *  - 不修改 shadowOrdinalCode。
 *
 * 本文件刻意不 import 任何 JSON 或 node:fs，保证可被浏览器包安全复用。
 */

export const SCHEMA_VERSION = "1.0.0";

export type Country = "CHN" | "USA" | "JPN" | "IND";
export const COUNTRIES: Country[] = ["CHN", "USA", "JPN", "IND"];
export const TARGET_YEARS: [number, number] = [2000, 2023];

export interface CapitalFormationMeta {
  canonicalIndicatorId: string;
  displayNameZh: string;
  displayNameEn: string;
  sourceId: string;
  sourceIndicatorCode: string;
  officialIndicatorName: string;
  unit: string;
  frequency: string;
  timeBasis: string;
  canBeNegative: boolean;
  directionality: string;
  developmentLayer: string;
  currentRole: string;
  formalScoreEligible: boolean;
  formalCloseEligible: boolean;
  shadowResearchEligible: boolean;
  displayLayerCandidate: boolean;
  displayLayerEligible: boolean;
  displayLayerEligibilityStatus: string;
  formalKlineEligible: boolean;
  economicMeaning: string;
  interpretation: string;
  knownLimitations: string[];
  sourceMetadataReference: string;
}

/**
 * 选定指标元数据（候选 B：NE.GDI.FTOT.ZS）。
 * 选择依据：与候选 A（NE.GDI.TOTL.ZS 总资本形成）覆盖与质量完全相等，
 * 按 §五 平局规则优先经济含义更聚焦的固定资本形成。
 */
export const CAPITAL_FORMATION_META: CapitalFormationMeta = {
  canonicalIndicatorId: "grossFixedCapitalFormationShare",
  displayNameZh: "固定资本形成总额占GDP比重",
  displayNameEn: "Gross Fixed Capital Formation (% of GDP)",
  sourceId: "WDI",
  sourceIndicatorCode: "NE.GDI.FTOT.ZS",
  officialIndicatorName: "Gross fixed capital formation (% of GDP)",
  unit: "% of GDP",
  frequency: "annual",
  timeBasis: "calendar year",
  canBeNegative: false,
  directionality: "higher share ≠ higher quality",
  developmentLayer: "momentum",
  currentRole: "experimentalShadowIndicator",
  formalScoreEligible: false,
  formalCloseEligible: false,
  shadowResearchEligible: true,
  displayLayerCandidate: true,
  displayLayerEligible: false,
  displayLayerEligibilityStatus: "pendingDesignValidation",
  formalKlineEligible: false,
  economicMeaning:
    "固定资本形成（厂房、设备、基础设施等固定资产投资）占 GDP 的比重，反映经济对资本投入的依赖与资本深化程度。",
  interpretation:
    "该比例是结构性比例，不是增长率，不能直接与 GDP 增长率或劳动生产率增长率相加或平均。高占比不等于高质量增长，低占比不等于投资不足。",
  knownLimitations: [
    "固定资本形成仍不能区分投资质量（房地产、基建、制造业投资性质不同）；",
    "不同国家价格、制度与统计口径存在差异；",
    "高是结构事实，不等于资本回报率高或效率高；",
    "投资对增长或生产率的影响可能存在多年滞后；",
    "占比相同不代表经济结构相同。",
  ],
  sourceMetadataReference:
    "World Bank, World Development Indicators, NE.GDI.FTOT.ZS (lastupdated 2026-07-01).",
};

/** Phase 12 最终评级：工程完整，限制来自研究解释与展示资格。 */
export const PHASE12_FINAL_RATING = "PASS_WITH_LIMITATIONS";

/**
 * Phase 12 机器可读产品资格（与 summary.json 的 productQualification 保持一致）。
 * 批准进入影子研究层与展示设计候选；暂不批准正式前端集成。
 */
export const PHASE12_PRODUCT_QUALIFICATION = {
  developmentLayer: "momentum",
  currentRole: "experimentalShadowIndicator",
  shadowResearchEligible: true,
  displayLayerCandidate: true,
  displayLayerEligible: false,
  displayLayerEligibilityStatus: "pendingDesignValidation",
  formalCloseEligible: false,
  formalScoreEligible: false,
  formalKlineEligible: false,
} as const;

export interface CapitalFormationRecord {
  schemaVersion: string;
  sourceId: string;
  sourceIndicatorCode: string;
  canonicalIndicatorId: string;
  country: Country;
  year: number;
  /** % of GDP；仅当 status==="available" 时有效 */
  value: number;
  unit: string;
  frequency: string;
  timeBasis: string;
  sourceReference: string;
  retrievedAt: string;
  /** missing 表示源数据为空/非数值，绝不静默置 0 */
  status: "available" | "missing";
}

interface WdiRawRecord {
  indicator: { id: string; value: string };
  country: { id: string; value: string };
  countryiso3code: string;
  date: string;
  value: number | null | string;
  unit?: string;
  obs_status?: string;
  decimal?: number;
}

export interface CapitalFormationParseReport {
  sourceIndicatorCode: string;
  officialIndicatorName: string;
  totalRaw: number;
  available: number;
  missing: number;
  nonNumericTreatedMissing: number;
  duplicates: number;
  recordsPerCountry: Record<Country, number>;
  missingYears: Record<Country, number[]>;
}

/**
 * 解析 WDI 原始响应 [header, records] 为标准化记录。
 * 空值 / 非数值 → status="missing"（绝不静默置 0）。检测同年重复。
 */
export function parseWdiCapitalFormation(
  raw: [unknown, WdiRawRecord[]],
  opts: { retrievedAt: string; sourceReference: string },
): { records: CapitalFormationRecord[]; report: CapitalFormationParseReport } {
  const header = raw[0] as { total?: number; lastupdated?: string };
  const rows = raw[1] ?? [];
  const records: CapitalFormationRecord[] = [];
  const seen = new Map<string, number>();
  let duplicates = 0;
  const perCountry: Record<Country, number> = { CHN: 0, USA: 0, JPN: 0, IND: 0 };
  const missingYears: Record<Country, number[]> = { CHN: [], USA: [], JPN: [], IND: [] };
  let available = 0;
  let missing = 0;
  let nonNumeric = 0;

  for (const r of rows) {
    const country = r.countryiso3code as Country;
    const year = parseInt(r.date, 10);
    const key = `${country}:${year}`;
    if (seen.has(key)) {
      duplicates += 1;
      continue;
    }
    seen.set(key, 1);

    const rawVal = r.value;
    let num: number | null = null;
    if (rawVal !== null && rawVal !== "" && rawVal !== undefined) {
      const f = typeof rawVal === "number" ? rawVal : parseFloat(String(rawVal));
      if (!Number.isNaN(f) && Number.isFinite(f)) num = f;
      else nonNumeric += 1;
    }

    if (num === null) {
      missing += 1;
      missingYears[country].push(year);
      records.push({
        schemaVersion: SCHEMA_VERSION,
        sourceId: "WDI",
        sourceIndicatorCode: CAPITAL_FORMATION_META.sourceIndicatorCode,
        canonicalIndicatorId: CAPITAL_FORMATION_META.canonicalIndicatorId,
        country,
        year,
        value: NaN,
        unit: CAPITAL_FORMATION_META.unit,
        frequency: CAPITAL_FORMATION_META.frequency,
        timeBasis: CAPITAL_FORMATION_META.timeBasis,
        sourceReference: opts.sourceReference,
        retrievedAt: opts.retrievedAt,
        status: "missing",
      });
      continue;
    }

    available += 1;
    perCountry[country] += 1;
    records.push({
      schemaVersion: SCHEMA_VERSION,
      sourceId: "WDI",
      sourceIndicatorCode: CAPITAL_FORMATION_META.sourceIndicatorCode,
      canonicalIndicatorId: CAPITAL_FORMATION_META.canonicalIndicatorId,
      country,
      year,
      value: num,
      unit: CAPITAL_FORMATION_META.unit,
      frequency: CAPITAL_FORMATION_META.frequency,
      timeBasis: CAPITAL_FORMATION_META.timeBasis,
      sourceReference: opts.sourceReference,
      retrievedAt: opts.retrievedAt,
      status: "available",
    });
  }

  const report: CapitalFormationParseReport = {
    sourceIndicatorCode: CAPITAL_FORMATION_META.sourceIndicatorCode,
    officialIndicatorName: CAPITAL_FORMATION_META.officialIndicatorName,
    totalRaw: header.total ?? rows.length,
    available,
    missing,
    nonNumericTreatedMissing: nonNumeric,
    duplicates,
    recordsPerCountry: perCountry,
    missingYears,
  };

  return { records, report };
}

/** 取某国全部可用年份的资本形成占比数组（升序排列后取中位数）。 */
export function countryValues(records: CapitalFormationRecord[], country: Country): number[] {
  return records
    .filter((r) => r.country === country && r.status === "available")
    .map((r) => r.value);
}

/** 中位数：偶数个取中间两值平均；空数组返回 NaN。 */
export function median(values: number[]): number {
  if (values.length === 0) return NaN;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export type InvestmentLevel = "high" | "low";

/**
 * 高/低投资分类（预注册规则）：
 *   value > 中位数 → high
 *   value <= 中位数 → low（含等于中位数，归入 not-high）
 * 中位数仅基于该国 2000–2023 自身历史分布，非跨国绝对阈值。
 */
export function investmentLevel(value: number, countryMedian: number): InvestmentLevel {
  return value > countryMedian ? "high" : "low";
}

export type ExploratoryInvestmentState = "I1" | "I2" | "I3" | "I4";

export const EXPLORATORY_STATE_META: Record<
  ExploratoryInvestmentState,
  { zh: string; en: string }
> = {
  I1: { zh: "高投资扩张", en: "High-Investment Growth" },
  I2: { zh: "低投资扩张", en: "Low-Investment Growth" },
  I3: { zh: "高投资收缩", en: "High-Investment Contraction" },
  I4: { zh: "低投资收缩", en: "Low-Investment Contraction" },
};

/**
 * I1–I4 探索性状态：高/低投资 × GDP 增长正负。
 * 仅用于探索增长与投入结构，不解释 I1 最好 / I4 最差。
 */
export function exploratoryState(
  level: InvestmentLevel,
  gdpGrowthPositive: boolean,
): ExploratoryInvestmentState {
  if (level === "high" && gdpGrowthPositive) return "I1";
  if (level === "low" && gdpGrowthPositive) return "I2";
  if (level === "high" && !gdpGrowthPositive) return "I3";
  return "I4";
}

/** Pearson 描述性相关；仅用双方均可用的配对；样本数 n 一并返回。 */
export function pearson(
  xs: number[],
  ys: number[],
): { r: number; n: number } | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return null;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    sx += xs[i];
    sy += ys[i];
  }
  const mx = sx / n;
  const my = sy / n;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const den = Math.sqrt(dx2 * dy2);
  if (den === 0) return null;
  return { r: num / den, n };
}

/** 按 (country, year) 建立索引。 */
export function indexByCountryYear<T extends { country: Country; year: number }>(
  items: T[],
): Map<string, T> {
  const m = new Map<string, T>();
  for (const it of items) m.set(`${it.country}:${it.year}`, it);
  return m;
}

export interface JointStateLite {
  country: Country;
  year: number;
  gdpGrowth: number;
  laborProductivityGrowth: number;
  stateCode: "A" | "B" | "C" | "D";
}

export interface CapitalFormationJointOverlayRecord {
  country: Country;
  year: number;
  /** 联合状态代码（来自 Phase 10B，本层不修改） */
  jointStateCode: "A" | "B" | "C" | "D";
  gdpGrowth: number;
  laborProductivityGrowth: number;
  capitalFormationShare: number;
  capitalFormationStatus: "available" | "missing";
  investmentLevel: InvestmentLevel | null;
  exploratoryState: ExploratoryInvestmentState | null;
}

/**
 * 把资本形成作为第三维解释叠加到现有 A/B/C/D 联合状态之上。
 * 不修改 A/B/C/D 分类；仅附加投资水平与探索性状态。
 */
export function buildJointStateOverlay(
  cfRecords: CapitalFormationRecord[],
  jointStates: JointStateLite[],
  countryMedians: Record<Country, number>,
): CapitalFormationJointOverlayRecord[] {
  const cfIndex = indexByCountryYear(cfRecords);
  const out: CapitalFormationJointOverlayRecord[] = [];
  for (const js of jointStates) {
    const cf = cfIndex.get(`${js.country}:${js.year}`);
    let share = NaN;
    let status: "available" | "missing" = "missing";
    let level: InvestmentLevel | null = null;
    let exp: ExploratoryInvestmentState | null = null;
    if (cf && cf.status === "available") {
      share = cf.value;
      status = "available";
      level = investmentLevel(share, countryMedians[js.country]);
      exp = exploratoryState(level, js.gdpGrowth > 0);
    }
    out.push({
      country: js.country,
      year: js.year,
      jointStateCode: js.stateCode,
      gdpGrowth: js.gdpGrowth,
      laborProductivityGrowth: js.laborProductivityGrowth,
      capitalFormationShare: status === "available" ? share : NaN,
      capitalFormationStatus: status,
      investmentLevel: level,
      exploratoryState: exp,
    });
  }
  return out;
}
