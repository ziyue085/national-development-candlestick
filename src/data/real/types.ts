/**
 * Phase 7 真实数据层 —— 全部类型定义（可审计、可溯源、可复现）。
 *
 * 设计原则：
 * - 真实数据与模拟数据（src/data/indicators.ts 等）物理 + 逻辑隔离；
 * - 每条观测都带 observationStatus / source / vintage / hash；
 * - raw 快照不可变，vintage 可追踪，修订不覆盖历史；
 * - 所有类型与 docs/phase7/*.md 文档一一对应。
 */

// ============================ 指标注册表 ============================

export type IndicatorDirection =
  | "positive"
  | "negative"
  | "neutral"
  | "nonlinear";

export type Frequency = "annual" | "quarterly" | "monthly" | "irregular";

export type AggregationMethod =
  | "mean"
  | "median"
  | "sum"
  | "last"
  | "first"
  | "min"
  | "max"
  | "none";

export type IndicatorDimension =
  | "economy"
  | "fiscalFinance"
  | "populationHumanCapital"
  | "technologyInnovation"
  | "socialDevelopment"
  | "governance"
  | "externalSecurity"
  | "resourcesEnvironment";

export type RegistryStatus = "approved" | "candidate" | "deferred" | "rejected";

export interface NonlinearConfig {
  optimal: number;
  tolerance: number;
  shape: "gaussian" | "quadratic" | "piecewise";
  lowerBound?: number;
  upperBound?: number;
}

export interface IndicatorRegistryEntry {
  id: string;

  displayNameZh: string;
  displayNameEn: string;

  dimension: IndicatorDimension;

  definition: string;
  inclusionRationale: string;

  unit: string;
  frequency: Frequency;

  direction: IndicatorDirection;

  nonlinearConfig?: NonlinearConfig;

  annualAggregation: AggregationMethod;

  sourcePriority: string[];
  sourceSeriesCodes: Record<string, string>;

  countryCodeSystem: "ISO3" | "WorldBank" | "IMF" | "UN_M49" | "custom";

  expectedStartYear?: number;
  expectedEndYear?: number;

  releaseLagMonths?: number;

  canBeNegative: boolean;
  isRatio: boolean;
  isPercentage: boolean;
  isIndex: boolean;

  nominalOrReal?: "nominal" | "real" | "notApplicable";
  priceBaseYear?: number;
  currencyBasis?: string;

  denominator?: string;

  missingPolicy: string;
  revisionPolicy: string;

  comparabilityWarnings: string[];

  status: RegistryStatus;

  version: string;
}

// ============================ 数据源注册表 ============================

export type AccessMethod =
  | "api"
  | "bulkDownload"
  | "csv"
  | "json"
  | "sdmx"
  | "manual";

export type AuthMethod = "none" | "apiKey" | "account" | "restricted";

export type SourceStatus =
  | "approved"
  | "candidate"
  | "restricted"
  | "rejected";

export interface DataSourceRegistryEntry {
  id: string;
  name: string;
  organization: string;

  baseUrl: string;
  documentationUrl: string;

  accessMethod: AccessMethod;
  authentication: AuthMethod;

  license: string;
  redistributionAllowed: boolean;
  /**
   * Phase 9B.1 新增（最小兼容扩展，可选）：将"许可"与"项目治理"分开。
   * - redistributionPolicy：数据再分发政策（如 allowedWithAttribution）；
   * - rawRepositoryPolicy：原始响应存放政策（如 externalOnly = 仅仓库外缓存，不进 Git）。
   * 旧字段 redistributionAllowed 保留以保证旧读取兼容。
   */
  redistributionPolicy?: string;
  rawRepositoryPolicy?: string;
  /** Phase 9B.1：IMF WEO SDMX 3.0 接入所需的可选元数据（旧条目不强制） */
  sdmxApiBaseUrl?: string;
  sdmxDataflow?: string;
  sdmxStructureVersion?: string;

  updateFrequency: string;
  typicalReleaseLag: string;

  supportsHistoricalRevisions: boolean;
  revisionNotes: string;

  countryCodeSystem: string;

  strengths: string[];
  weaknesses: string[];

  priority: number;

  status: SourceStatus;
}

// ============================ 国家实体注册表 ============================

export interface CountryRegistryEntry {
  internalCode: string;
  iso3?: string;
  worldBankCode?: string;
  imfCode?: string;
  unM49?: string;

  nameZh: string;
  nameEn: string;

  /** 区域（支持 regionalPeers 比较模式） */
  region?: string;
  /** 发展阶段分组（支持 developmentPeers 比较模式，建议用世行收入组） */
  developmentGroup?: string;

  validFrom?: string;
  validTo?: string;

  predecessorCodes?: string[];
  successorCodes?: string[];

  notes: string[];
}

// ============================ 观测状态与时间语义 ============================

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

export interface ObservationTime {
  referenceYear: number;
  referencePeriod?: string;
  publishedAt?: string;
  retrievedAt: string;
  vintage: string;
}

export interface RawObservation {
  indicatorId: string;
  countryCode: string;

  referenceYear: number;

  value: number | null;
  unit: string;

  sourceId: string;
  sourceSeriesCode: string;

  observationStatus: ObservationStatus;

  publishedAt?: string;
  retrievedAt: string;
  vintage: string;

  sourceUrl?: string;
  sourceFileHash?: string;

  /** Phase 8：溯源字段（§9 ObservationProvenance 的可序列化内核） */
  rawPage?: number;
  rawRecordIndex?: number;

  notes?: string[];

  qualityFlags: string[];
}

// ============================ 真实快照 manifest（§7） ============================

/** 单页原始响应的哈希与大小记录 */
export interface RawPageHash {
  page: number;
  file: string;
  sha256: string;
  byteSize: number;
}

/** 真实抓取 manifest（每个 indicator × retrievedAt 一份），逐页 hash 汇总 */
export interface RealSnapshotManifest {
  requestId: string;
  sourceId: string;
  indicatorId: string;
  seriesCode: string;
  retrievedAt: string;
  requestUrl: string;
  requestParams: Record<string, string>;
  httpStatus: number;
  contentType: string;
  /** 响应头中可用的版本/缓存信息（如 etag、last-modified），缺失则为空串 */
  responseHeaders: Record<string, string>;
  perPage: number;
  expectedPages: number;
  fetchedPages: number;
  expectedTotal: number;
  parsedTotal: number;
  pageHashes: RawPageHash[];
  /** 跨页重复观测数（按 country+year 去重计数） */
  duplicateCount: number;
  missingPageNumbers: number[];
  providerVersion: string;
  parserVersion: string;
  registryVersion: string;
  /** 综合页 hash 的合并 sha（manifest.sha256 的可复核值） */
  combinedSha256: string;
}

// ============================ 溯源（§9） ============================

export interface ObservationProvenance {
  sourceId: string;
  sourceSeriesCode: string;
  requestId: string;
  rawSnapshotPath: string;
  rawPage: number;
  rawRecordIndex: number;
  rawSnapshotHash: string;
  retrievedAt: string;
  registryVersion: string;
  parserVersion: string;
  curatorVersion: string;
}

// ============================ 分页审计（§8） ============================

export interface PaginationAudit {
  requestId: string;
  expectedPages: number;
  fetchedPages: number;
  expectedTotal: number;
  parsedTotal: number;
  duplicateCount: number;
  missingPageNumbers: number[];
  status: "pass" | "warning" | "fail";
}

// ============================ 真实 Pilot K 线审计（§17） ============================

export interface RealPilotCandleAudit {
  validYearCount: number;
  expectedYearCount: number;
  dataCoverage: number;
  effectiveWeightCoverage: number;
  sourceCount: number;
  sourceIds: string[];
  observationStatusCounts: Record<string, number>;
  unresolvedWarnings: string[];
}

// ============================ 评分覆盖率审计（§16） ============================
//
// 覆盖率口径（Phase 8.10.2A 明确，禁止无定义的箭头写法）：
//   originalWeightCoverage（Pilot 指标范围权重覆盖率）
//     = Σ_{维度 d 在 Pilot 中至少 1 个 approved 指标有有效观测} DEFAULT_WEIGHTS[d]
//       ÷ Σ_{全部 8 维度} DEFAULT_WEIGHTS[d]
//     → 回答「按权重计，有多少个维度已被 Pilot 覆盖（≥1 指标）」。
//   effectiveWeightCoverage（实际有效观测权重覆盖率）
//     = Σ_{维度 d 在 Pilot 中至少 1 个 approved 指标有有效观测} DEFAULT_WEIGHTS[d] × (该维度有效指标数 / 该维度注册指标数)
//       ÷ Σ_{全部 8 维度} DEFAULT_WEIGHTS[d]
//     → 回答「在已被覆盖的维度内，注册指标实际取得有效观测的比例（按权重）」。
//   二者是同一冻结快照上的两个正交视角，并非前后阶段变化关系；
//   0.47 与 0.257 之间不得写作 "0.47 → 0.257"。
//
// 附加可解释口径（均为同一快照的派生子指标，不改变上述两值）：
//   registryCoverage      = pilotApprovedIndicators / totalRegisteredIndicators（按指标计数）
//   pilotScopeCoverage    = validIndicators / pilotApprovedIndicators（按指标计数）
//   observationCoverage   = 有效观测数 / 理论观测数（= approved×国家数×年数）

export interface ScoreCoverageAudit {
  totalRegisteredIndicators: number;
  pilotApprovedIndicators: number;
  validIndicators: number;
  /** Pilot 指标范围权重覆盖率：覆盖（≥1 有效指标）维度权重 / 全部维度权重 */
  originalWeightCoverage: number;
  /** 实际有效观测权重覆盖率：覆盖维度内 (有效指标/注册指标) 加权平均 / 全部维度权重 */
  effectiveWeightCoverage: number;
  missingDimensions: string[];
  partialDimensions: string[];
  completeDimensions?: string[];
  registryCoverage?: number;
  pilotScopeCoverage?: number;
  observationCoverage?: number;
}

// ============================ 缺失 / 断点 / 异常值 / 修订 ============================

export type MissingReason =
  | "notReported"
  | "notApplicable"
  | "sourceUnavailable"
  | "countryNotCovered"
  | "seriesNotStarted"
  | "seriesDiscontinued"
  | "suppressed"
  | "parseError"
  | "sourceConflict"
  | "unknown";

export interface SeriesBreak {
  indicatorId: string;
  countryCode: string;
  year: number;
  type:
    | "definitionChange"
    | "methodologyChange"
    | "countryBoundaryChange"
    | "currencyChange"
    | "baseYearChange"
    | "sourceChange"
    | "unknown";
  description: string;
  source: string;
}

export interface OutlierAuditRecord {
  indicatorId: string;
  countryCode: string;
  year: number;
  value: number;
  detectionMethod: string;
  reason: string;
  decision: "retain" | "correct" | "exclude" | "pending";
  evidence: string[];
}

export interface ObservationRevision {
  indicatorId: string;
  countryCode: string;
  referenceYear: number;
  oldValue: number | null;
  newValue: number | null;
  oldVintage: string;
  newVintage: string;
  absoluteChange?: number;
  relativeChange?: number;
  detectedAt: string;
}

export interface TransformationRecord {
  inputUnit: string;
  outputUnit: string;
  formula: string;
  codeVersion: string;
}

export interface SourceConflictRecord {
  indicatorId: string;
  countryCode: string;
  year: number;
  values: Array<{ sourceId: string; value: number; vintage: string }>;
  selectedSourceId: string;
  selectionRule: string;
  relativeDifference?: number;
}

// ============================ 数据质量 ============================

export interface ObservationQuality {
  sourceReliability: number;
  definitionMatch: number;
  temporalComparability: number;
  crossCountryComparability: number;
  observationStatusScore: number;
  revisionStability: number;
  total: number;
}

// ============================ Provider 接口（§19） ============================

export type VintagePolicy = "latest" | "asOfDate" | "exactVintage";

export interface DataRequest {
  indicatorIds: string[];
  countryCodes: string[];
  startYear: number;
  endYear: number;
  vintagePolicy: VintagePolicy;
  asOfDate?: string;
  exactVintage?: string;
}

export interface DataFetchResult {
  observations: RawObservation[];
  metadata: {
    sourceId: string;
    requestId: string;
    retrievedAt: string;
    snapshotPath: string;
    snapshotHash: string;
  };
  warnings: string[];
}

export interface RealDataProvider {
  sourceId: string;
  validateRegistryEntry(indicator: IndicatorRegistryEntry): Promise<string[]>;
  fetch(request: DataRequest): Promise<DataFetchResult>;
  parseSnapshot(snapshotPath: string): Promise<RawObservation[]>;
}

// ============================ 原始快照元数据（§13） ============================

export interface RawSnapshotMetadata {
  sourceId: string;
  indicatorId: string;
  requestUrl: string;
  requestParams: Record<string, string>;
  retrievedAt: string;
  httpStatus: number;
  contentType: string;
  byteSize: number;
  sha256: string;
  sourceVersion?: string;
  license?: string;
  parserVersion: string;
}

// ============================ 运行日志（§28） ============================

export interface DataPipelineRun {
  runId: string;
  startedAt: string;
  completedAt?: string;
  command: string;
  gitCommit?: string;
  // ── Phase 8.10.6 canonical 组件版本（新增，可选以保证旧日志兼容） ──
  runLogSchemaVersion?: string;
  indicatorRegistryVersion: string;
  sourceRegistryVersion: string;
  countryRegistryVersion?: string;
  providerVersion?: string;
  parserVersion?: string;
  curatorVersion?: string;
  scoringVersion?: string;
  candleBuilderVersion?: string;
  // ── 运行元数据 ──
  inputs: string[];
  outputs: string[];
  warnings: string[];
  errors: string[];
  status: "running" | "success" | "partial" | "failed";
}

// ============================ 变更记录（§29） ============================

export interface RegistryChange {
  changedAt: string;
  changedBy: string;
  indicatorId: string;
  field: string;
  oldValue: unknown;
  newValue: unknown;
  reason: string;
  impact: "none" | "recomputeRequired" | "historicalSeriesChanged" | "breaking";
}

// ============================ 数据集模式（§30，逻辑隔离） ============================

export type DatasetMode = "mock" | "fixturePilot" | "realPilot";

/** Pilot 数据集的两种数据来源（fixture 合成 / 真实抓取） */
export type PilotDatasetMode = "fixturePilot" | "realPilot";

// ============================ 注册表整体校验结果 ============================

export interface RegistryValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  indicatorCount: number;
  sourceCount: number;
  countryCount: number;
  approvedIndicators: number;
}
