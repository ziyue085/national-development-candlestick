/**
 * Phase 9B.3 — 正式跨源比较执行层（WDI ↔ IMF WEO，gdpGrowth）。
 *
 * 本模块只做"装配 + 统计"：差异/区间/方向的核心公式全部复用 comparison.ts 的
 * `compareOne` / `roundTo` / `descriptiveBandOf` / `directionAgreementOf`（协议 1.0.0 冻结）。
 * 任何公式变更都必须回到 comparison.ts，避免实现漂移。
 *
 * 禁止（沿用协议）：sourceWinner / mergedValue / reconciledValue / officialTrueValue；
 * 不得修改 Phase 8 / Phase 9B.1 数据；不得把印度纳入同标签年主比较。
 */
import { compareOne } from "./comparison";
import type {
  ComparisonRecord,
  DescriptiveBand,
  DirectionAgreement,
  ConflictType,
  ComparabilityLevel,
  Confidence,
  IndependentSourceCountStatus,
  SharedUpstreamOriginExtent,
  SharedUpstreamOriginStatus,
  StatusClassification,
  ExclusionReason,
} from "./types";

export const MAIN_COUNTRIES = ["CHN", "USA", "JPN"] as const;
export type MainCountry = (typeof MAIN_COUNTRIES)[number];
export const YEAR_START = 2000;
export const YEAR_END = 2023;
export const THEORETICAL_PAIR_COUNT = 72;

export const COMPARABILITY_LEVEL: ComparabilityLevel = "conditionallyComparable";

/** WDI 单点（来自 curated）。 */
export interface WdiPoint {
  value: number;
  vintage: string;
  status: string;
}

/** IMF 单点（来自 staged）。 */
export interface ImfPoint {
  value: number;
  edition: string;
  publicationDate: string;
  rawSha256: string;
  timeBasis: string;
  directSameLabelYearComparisonAllowed: boolean;
  statusClassification: string;
  statusEvidence: string;
  sharedUpstreamOrigin: boolean;
}

/** 已加载并建好索引的对比输入。 */
export interface LoadedComparisonData {
  wdi: Record<string, Record<string, WdiPoint>>; // country -> year -> point
  imf: Record<string, Record<string, ImfPoint>>; // country -> year -> point
  wdiMeta: { sourceId: string; indicatorCode: string; reference: string; sha256: string };
  imfMeta: { sourceId: string; indicatorCode: string; edition: string; publicationDate: string; reference: string; sha256: string };
  protocol: { protocolVersion: string; protocolHash: string; generatedAt: string };
}

const INDEPENDENT_SOURCE_COUNT_STATUS: IndependentSourceCountStatus =
  "unverifiedDueToProbableSharedUpstreamOrigin";
const SHARED_UPSTREAM_ORIGIN_STATUS: SharedUpstreamOriginStatus = "probable";
const SHARED_UPSTREAM_ORIGIN_CONFIDENCE: Confidence = "medium";
const SHARED_UPSTREAM_ORIGIN_EXTENT: SharedUpstreamOriginExtent = "unknown";
const STATUS_CLASSIFICATION: StatusClassification = "historicalOrEstimateUnknown";

/** 构建单条主比较记录（CHN/USA/JPN × 2000–2023）。 */
export function buildRecord(country: string, year: number, data: LoadedComparisonData): ComparisonRecord {
  const yStr = String(year);
  const wdi = data.wdi[country]?.[yStr] ?? null;
  const imf = data.imf[country]?.[yStr] ?? null;
  const wdiValue = wdi ? wdi.value : null;
  const imfValue = imf ? imf.value : null;

  const cmp = compareOne({
    country,
    yearLabel: yStr,
    wdiValue,
    imfValue,
    directSameLabelYearComparisonAllowed: imf ? imf.directSameLabelYearComparisonAllowed : false,
    exclusionReason: "fiscalYearAlignment" as ExclusionReason,
  });

  return {
    schemaVersion: "1.0.0",
    canonicalIndicatorId: "gdpGrowth",
    country,
    yearLabel: yStr,

    wdiSourceId: data.wdiMeta.sourceId,
    wdiIndicatorCode: data.wdiMeta.indicatorCode,
    wdiValue,
    wdiUnit: "%",
    wdiRawOrCuratedReference: data.wdiMeta.reference,
    wdiVintageOrRetrievalContext: wdi ? wdi.vintage : "",

    imfSourceId: data.imfMeta.sourceId,
    imfIndicatorCode: data.imfMeta.indicatorCode,
    imfValue,
    imfUnit: "percent",
    imfEdition: data.imfMeta.edition,
    imfPublicationDate: data.imfMeta.publicationDate,
    imfRawSha256: imf ? imf.rawSha256 : "",
    imfStagedReference: data.imfMeta.reference,

    comparabilityLevel: COMPARABILITY_LEVEL,
    timeBasisWdi: "calendarYear",
    timeBasisImf: imf ? imf.timeBasis : "",
    directSameLabelYearComparisonAllowed: imf ? imf.directSameLabelYearComparisonAllowed : false,

    wdiPresent: cmp.wdiPresent,
    imfPresent: cmp.imfPresent,
    comparisonEligible: cmp.comparisonEligible,
    exclusionReason: cmp.exclusionReason,

    signedDifference: cmp.signedDifference,
    absoluteDifference: cmp.absoluteDifference,
    directionAgreement: cmp.directionAgreement,
    descriptiveBand: cmp.descriptiveBand,

    statusClassification: STATUS_CLASSIFICATION,
    statusEvidence: imf ? imf.statusEvidence : "wdi/imf point unavailable",

    sourceCount: 2,
    independentSourceCount: null,
    independentSourceCountStatus: INDEPENDENT_SOURCE_COUNT_STATUS,
    sharedUpstreamOriginStatus: SHARED_UPSTREAM_ORIGIN_STATUS,
    sharedUpstreamOriginConfidence: SHARED_UPSTREAM_ORIGIN_CONFIDENCE,
    sharedUpstreamOriginExtent: SHARED_UPSTREAM_ORIGIN_EXTENT,

    // 默认 unexplainedConflict（§VIII）：当前缺少逐条修订证据，不强行归因；
    // 有明证时再追加具体类型（本执行轮不追加）。
    conflictTypes: cmp.comparisonEligible ? (["unexplainedConflict"] as ConflictType[]) : [],

    protocolVersion: data.protocol.protocolVersion,
    protocolHash: data.protocol.protocolHash,
    generatedAt: data.protocol.generatedAt,
  };
}

/** 构建 72 条主比较记录。 */
export function buildMainComparison(data: LoadedComparisonData): ComparisonRecord[] {
  const recs: ComparisonRecord[] = [];
  for (const c of MAIN_COUNTRIES) {
    for (let y = YEAR_START; y <= YEAR_END; y++) recs.push(buildRecord(c, y, data));
  }
  return recs;
}

/** 印度排除附录（不计算同标签年差异）。 */
export interface IndiaAppendix {
  country: "IND";
  comparisonEligible: false;
  exclusionReason: "fiscalYearAlignment";
  timeBasis: "fiscalYear";
  yearLabelMeaning: string;
  wdiAvailable: boolean;
  imfAvailable: boolean;
  wdiYearCoverage: string;
  imfYearCoverage: string;
  note: string;
}

export function buildIndiaAppendix(data: LoadedComparisonData): IndiaAppendix {
  const wdiYears = Object.keys(data.wdi["IND"] ?? {}).map(Number).sort((a, b) => a - b);
  const imfYears = Object.keys(data.imf["IND"] ?? {}).map(Number).sort((a, b) => a - b);
  return {
    country: "IND",
    comparisonEligible: false,
    exclusionReason: "fiscalYearAlignment",
    timeBasis: "fiscalYear",
    yearLabelMeaning: "WEO 2023 = FY2023/24（印度财政年，不与自然年 WDI 直接同名年比较）",
    wdiAvailable: wdiYears.length > 0,
    imfAvailable: imfYears.length > 0,
    wdiYearCoverage: wdiYears.length ? `${wdiYears[0]}–${wdiYears[wdiYears.length - 1]}` : "none",
    imfYearCoverage: imfYears.length ? `${imfYears[0]}–${imfYears[imfYears.length - 1]}` : "none",
    note: "印度仅进 coverage / lineage / timeAlignment / descriptive 附录；不计算同标签年 WDI—IMF 差异。",
  };
}

// ---------- 统计 ----------

function median(xs: number[]): number {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function emptyBandCounts(): Record<DescriptiveBand, number> {
  return { band1: 0, band2: 0, band3: 0, band4: 0 };
}

/** 方向一致率：两源符号"完全一致"（同正/同负/同零）占可比较对数的比例。 */
function directionAgreementRate(records: ComparisonRecord[]): number {
  const eligible = records.filter((r) => r.comparisonEligible);
  if (eligible.length === 0) return NaN;
  const agree = eligible.filter(
    (r) => r.directionAgreement === "samePositive" || r.directionAgreement === "sameNegative" || r.directionAgreement === "bothZero",
  ).length;
  return agree / eligible.length;
}

export interface CountryStat {
  country: string;
  eligiblePairCount: number;
  missingPairCount: number;
  meanSignedDifference: number;
  medianSignedDifference: number;
  meanAbsoluteDifference: number;
  medianAbsoluteDifference: number;
  maxAbsoluteDifference: number;
  directionAgreementRate: number;
  descriptiveBandCounts: Record<DescriptiveBand, number>;
  topAbsoluteDifference: { year: string; absoluteDifference: number }[];
  signConflictYears: string[];
}

export interface PooledStat {
  pooledEligiblePairCount: number;
  pooledMeanSignedDifference: number;
  pooledMedianSignedDifference: number;
  pooledMeanAbsoluteDifference: number;
  pooledMedianAbsoluteDifference: number;
  pooledDirectionAgreementRate: number;
  pooledDescriptiveBandCounts: Record<DescriptiveBand, number>;
  note: string;
}

export interface ComparisonSummary {
  schemaVersion: string;
  protocolVersion: string;
  protocolHash: string;
  generatedAt: string;
  overall: {
    pairCount: number;
    eligiblePairCount: number;
    missingPairCount: number;
    meanSignedDifference: number;
    medianSignedDifference: number;
    meanAbsoluteDifference: number;
    medianAbsoluteDifference: number;
    maxAbsoluteDifference: number;
    directionAgreementRate: number;
    descriptiveBandCounts: Record<DescriptiveBand, number>;
    top5AbsoluteDifference: { country: string; year: string; absoluteDifference: number }[];
    allSignConflict: { country: string; year: string }[];
  };
  byCountry: Record<string, CountryStat>;
  pooled: PooledStat;
}

function countryStat(country: string, records: ComparisonRecord[]): CountryStat {
  const elig = records.filter((r) => r.comparisonEligible);
  const signed = elig.map((r) => r.signedDifference as number);
  const abs = elig.map((r) => r.absoluteDifference as number);
  const bands = emptyBandCounts();
  for (const r of elig) if (r.descriptiveBand) bands[r.descriptiveBand]++;
  const top = [...elig]
    .map((r) => ({ year: r.yearLabel, absoluteDifference: r.absoluteDifference as number }))
    .sort((a, b) => b.absoluteDifference - a.absoluteDifference)
    .slice(0, 5);
  const signConflict = elig.filter((r) => r.directionAgreement === "signConflict").map((r) => r.yearLabel);
  return {
    country,
    eligiblePairCount: elig.length,
    missingPairCount: records.length - elig.length,
    meanSignedDifference: meanOf(signed),
    medianSignedDifference: median(signed),
    meanAbsoluteDifference: meanOf(abs),
    medianAbsoluteDifference: median(abs),
    maxAbsoluteDifference: Math.max(...abs),
    directionAgreementRate: directionAgreementRate(records),
    descriptiveBandCounts: bands,
    topAbsoluteDifference: top,
    signConflictYears: signConflict,
  };
}

function meanOf(xs: number[]): number {
  if (xs.length === 0) return NaN;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

export function computeSummary(records: ComparisonRecord[], protocol: LoadedComparisonData["protocol"]): ComparisonSummary {
  const eligible = records.filter((r) => r.comparisonEligible);
  const signed = eligible.map((r) => r.signedDifference as number);
  const abs = eligible.map((r) => r.absoluteDifference as number);
  const bands = emptyBandCounts();
  for (const r of eligible) if (r.descriptiveBand) bands[r.descriptiveBand]++;

  const byCountry: Record<string, CountryStat> = {};
  for (const c of MAIN_COUNTRIES) byCountry[c] = countryStat(c, records.filter((r) => r.country === c));

  const pooledBands = emptyBandCounts();
  for (const r of eligible) if (r.descriptiveBand) pooledBands[r.descriptiveBand]++;

  const top5 = [...eligible]
    .map((r) => ({ country: r.country, year: r.yearLabel, absoluteDifference: r.absoluteDifference as number }))
    .sort((a, b) => b.absoluteDifference - a.absoluteDifference)
    .slice(0, 5);
  const allSignConflict = eligible
    .filter((r) => r.directionAgreement === "signConflict")
    .map((r) => ({ country: r.country, year: r.yearLabel }));

  return {
    schemaVersion: "1.0.0",
    protocolVersion: protocol.protocolVersion,
    protocolHash: protocol.protocolHash,
    generatedAt: protocol.generatedAt,
    overall: {
      pairCount: records.length,
      eligiblePairCount: eligible.length,
      missingPairCount: records.length - eligible.length,
      meanSignedDifference: meanOf(signed),
      medianSignedDifference: median(signed),
      meanAbsoluteDifference: meanOf(abs),
      medianAbsoluteDifference: median(abs),
      maxAbsoluteDifference: Math.max(...abs),
      directionAgreementRate: directionAgreementRate(records),
      descriptiveBandCounts: bands,
      top5AbsoluteDifference: top5,
      allSignConflict,
    },
    byCountry,
    pooled: {
      pooledEligiblePairCount: eligible.length,
      pooledMeanSignedDifference: meanOf(signed),
      pooledMedianSignedDifference: median(signed),
      pooledMeanAbsoluteDifference: meanOf(abs),
      pooledMedianAbsoluteDifference: median(abs),
      pooledDirectionAgreementRate: directionAgreementRate(records),
      pooledDescriptiveBandCounts: pooledBands,
      note: "pooled 统计 ≠ 国家等权统计；pooled 为 72 条记录的直接汇总，国家等权需另行单独计算（本轮未实现）。",
    },
  };
}

/** 顶层装配：72 主记录 + IND 附录 + 汇总。 */
export interface ComparisonResult {
  schemaVersion: string;
  protocolVersion: string;
  protocolHash: string;
  generatedAt: string;
  indicatorPairing: {
    canonicalIndicatorId: string;
    wdiSourceId: string;
    wdiIndicatorCode: string;
    imfSourceId: string;
    imfIndicatorCode: string;
    unit: string;
    comparabilityLevel: ComparabilityLevel;
  };
  mainComparison: {
    countries: string[];
    yearStart: number;
    yearEnd: number;
    theoreticalPairCount: number;
    records: ComparisonRecord[];
  };
  indiaAppendix: IndiaAppendix;
}

export function buildComparison(data: LoadedComparisonData): { result: ComparisonResult; summary: ComparisonSummary } {
  const records = buildMainComparison(data);
  const india = buildIndiaAppendix(data);
  const summary = computeSummary(records, data.protocol);
  const result: ComparisonResult = {
    schemaVersion: "1.0.0",
    protocolVersion: data.protocol.protocolVersion,
    protocolHash: data.protocol.protocolHash,
    generatedAt: data.protocol.generatedAt,
    indicatorPairing: {
      canonicalIndicatorId: "gdpGrowth",
      wdiSourceId: data.wdiMeta.sourceId,
      wdiIndicatorCode: data.wdiMeta.indicatorCode,
      imfSourceId: data.imfMeta.sourceId,
      imfIndicatorCode: data.imfMeta.indicatorCode,
      unit: "percentage points",
      comparabilityLevel: COMPARABILITY_LEVEL,
    },
    mainComparison: {
      countries: [...MAIN_COUNTRIES],
      yearStart: YEAR_START,
      yearEnd: YEAR_END,
      theoreticalPairCount: THEORETICAL_PAIR_COUNT,
      records,
    },
    indiaAppendix: india,
  };
  return { result, summary };
}
