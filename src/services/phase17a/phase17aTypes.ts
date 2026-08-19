/**
 * Phase 17A — 类型定义（长期宏观与生活结果年度骨干）。
 *
 * 设计原则（对应 Phase 17A 启动提示词 §十三-§廿一）：
 * - 每条标准化记录可溯源到原始响应 SHA-256；
 * - 不插值、不填充、不拼接（noInterpolation / noFill / noSplice）；
 * - 数据类型显式标注（WDI = 国际组织估计，非"观测官方"）；
 * - 可比性状态不自动标 fullyComparable；断点未知则留 null（绝不编造年份）；
 * - 严格遵守 WDI/Maddison 边界与主权实体边界；
 * - 无 NDRI 评分 / 排名 / OHLC / 因果声明。
 */

export type Phase17aIndicatorGroup = "macro" | "outcome";

/** 数据类型（§十三）。WDI 现代数据归为 internationalOrganizationEstimate。 */
export type DataType =
  | "observedOfficial"
  | "officialBackcast"
  | "historicalReconstruction"
  | "proxyEstimate"
  | "internationalOrganizationEstimate"
  | "unknownOfficialOrEstimate";

export type ComparabilityStatus =
  | "fullyComparable"
  | "conditionallyComparable"
  | "limitedComparability"
  | "notDirectlyComparable";

export type ObservationStatus =
  | "observed"
  | "officialEstimate"
  | "officialUnspecified"
  | "modeledEstimate"
  | "provisional"
  | "forecast"
  | "interpolated"
  | "imputed"
  | "missing";

export type ContinuityStatus = "continuous" | "gap" | "unknown";

export type SeriesBreakType =
  | "sourceChange"
  | "baseYearChange"
  | "pppBenchmarkChange"
  | "methodologyChange"
  | "countryBoundaryChange"
  | "seriesDefinitionChange"
  | "unknownBreak";

export interface SeriesBreak {
  year: number;
  type: SeriesBreakType;
  description: string;
  source: string;
}

/** 单个指标规范（§十二/§十三）。 */
export interface Phase17aIndicatorSpec {
  /** WDI 系列代码，例如 NY.GDP.PCAP.KD */
  indicatorCode: string;
  group: Phase17aIndicatorGroup;
  /** 若与 Phase 8 注册表某 approved 指标一致，记录其 registry id */
  phase8RegistryId?: string;
  /** 是否在 Phase 8 指标注册表中已注册（approved） */
  phase8RegistryMatch: boolean;
  displayNameZh: string;
  displayNameEn: string;
  unit: string;
  direction: "positive" | "negative" | "neutral" | "nonlinear";
  definition: string;
  /** 该指标记录的跨国家可比性基线假设 */
  crossCountryComparability: ComparabilityStatus;
  methodologyWarnings: string[];
}

export interface Phase17aCountrySpec {
  countryCode: string; // ISO3
  nameZh: string;
  nameEn: string;
}

/** 标准化记录（§十三） */
export interface BackboneRecord {
  countryCode: string;
  indicatorCode: string;
  year: number;
  value: number | null;
  unit: string;
  /** 固定为 WORLD_BANK_WDI */
  sourceId: string;
  /** 该记录所来源的原始响应文件 SHA-256 */
  responseSha256: string;
  dataType: DataType;
  comparabilityStatus: ComparabilityStatus;
  observationStatus: ObservationStatus;
  isMissing: boolean;
  methodologyWarning: string[];
  /** 断点；null = 未检测 / 未知（绝不编造年份） */
  seriesBreak: SeriesBreak | null;
}

/** 覆盖审计（每个 country×indicator，§十四） */
export interface CoverageEntry {
  countryCode: string;
  indicatorCode: string;
  group: Phase17aIndicatorGroup;
  actualFirstValidYear: number | null;
  actualLastValidYear: number | null;
  /** 有效（非 null）记录数 */
  recordCount: number;
  /** [firstValid, lastValid] 年跨度 */
  expectedYearCount: number;
  missingYearCount: number;
  missingYears: number[];
  duplicateCount: number;
  nonNumericCount: number;
  /** 响应中 value=null 的条数 */
  nullCount: number;
  continuityStatus: ContinuityStatus;
  /** 断点检测结果：detected / unknown / none */
  seriesBreakDetected: "detected" | "unknown" | "none";
}

export interface YearRange {
  startYear: number;
  endYear: number;
}

export interface ComparabilityGrade {
  dimension: "withinCountry" | "crossCountry" | "crossIndicator";
  /** 关联键：withinCountry→countryCode；crossCountry→indicatorCode；crossIndicator→pairKey */
  key: string;
  status: ComparabilityStatus;
  notes: string[];
}

/** 单指标抓取 manifest（落库内 data/phase17a/manifests） */
export interface Phase17aManifest {
  indicatorCode: string;
  retrievedAt: string;
  sourceId: string;
  requestUrl: string;
  requestParams: {
    country: string;
    indicator: string;
    format: string;
    date: string;
    per_page: string;
  };
  httpStatus: number;
  responseHeaders: Record<string, string>;
  rawCachePath: string;
  responseSha256: string;
  expectedTotal: number;
  parsedTotal: number;
  duplicateCount: number;
  recordCount: number;
  byteSize: number;
  fetchedAt: string;
}

/** 最终结果 JSON（§廿二） */
export interface LongRunBackboneResult {
  artifactId: string;
  phase: "17A";
  phaseName: string;
  generatedAt: string;
  retrievedAt: string;
  source: {
    sourceId: string;
    sourceName: string;
    license: string;
    vintageNote: string;
  };
  countries: Phase17aCountrySpec[];
  indicators: Phase17aIndicatorSpec[];
  yearRangeRequested: YearRange;
  requestManifestRefs: string[];
  recordCount: number;
  fullAvailableRangeByCountry: Record<string, YearRange>;
  commonComparableRangeByCountry: Record<string, YearRange>;
  commonComparableRanges: {
    macro4ByCountry: Record<string, YearRange>;
    macro4AllCountries: YearRange;
    outcome2ByCountry: Record<string, YearRange>;
    outcome2AllCountries: YearRange;
    sixIndicatorByCountry: Record<string, YearRange>;
    sixIndicatorAllCountries: YearRange;
  };
  coverageMatrix: CoverageEntry[];
  comparability: {
    withinCountry: ComparabilityGrade[];
    crossCountry: ComparabilityGrade[];
    crossIndicator: ComparabilityGrade[];
  };
  boundaries: {
    wdiMaddison: {
      maddisonIntegrated: false;
      silentMergeAllowed: false;
      silentAverageAllowed: false;
      overlapComparisonRequired: true;
      wdiEvidenceLevel: "modern";
      maddisonEvidenceLevel: "historicalReconstruction";
    };
    sovereign: {
      sovereignEntityBoundaryRespected: true;
      historicalEntityReconstruction: false;
      codesUsed: string[];
    };
  };
  noNdr: {
    ndriEligible: false;
    ndriFoundationPotential: "improved";
    noScore: true;
    noRanking: true;
    noOhcl: true;
    causalClaims: false;
  };
  fidelity: {
    noInterpolation: true;
    noFill: true;
    noSplice: true;
    realApiCalls: true;
    rawCacheOutsideRepo: true;
  };
  /**
   * 骨干完成状态拆分（§三）：
   * - longRunWdiBackboneCompleted：1960-2024 的 WDI 现代统计长期骨干已完成；
   * - fullHistoricalBackboneCompleted：更早的历史重建骨干（含 Maddison）尚未完成；
   * - historicalBackboneCompleted：兼容旧字段，恒为 false，不得单独代表整个 Phase 17A 状态。
   */
  longRunWdiBackboneCompleted: boolean;
  fullHistoricalBackboneCompleted: boolean;
  historicalBackboneCompleted: false;
  gate: {
    rating: "PASS" | "PASS_WITH_LIMITATIONS" | "FAIL" | "INCOMPLETE";
    limitations: string[];
  };
}
