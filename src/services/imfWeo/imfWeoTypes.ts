/**
 * Phase 9B.1 — IMF WEO 模块类型定义（可审计、可溯源、可复现）。
 *
 * 范围严格限定：IMF.RES:WEO / NGDP_RPCH / April 2026 edition / 四国 / 2000-2023。
 * 本文件不含任何网络逻辑；网络与缓存由 retriever.ts 负责。
 */

/** 固定数据契约（§四）。所有 Phase 9B.1 流程共享同一份不可变契约。 */
export interface ImfWeoRequestSpec {
  schemaVersion: string;
  sourceId: "IMF_WEO";
  dataflow: "IMF.RES:WEO";
  structureVersion: "9.0.0";
  selectedEdition: "April 2026";
  expectedPublicationDate: "2026-04-14";
  indicator: "NGDP_RPCH";
  frequency: "A";
  countries: ["CHN", "USA", "JPN", "IND"];
  yearStart: 2000;
  yearEnd: 2023;
  /** §四 附加记录 */
  latestWEOUpdateKnownAtImplementation: string;
  selectedEditionRemains: "April 2026";
  mixLatestUpdateIntoDataset: false;
  /** 访问契约（§七 请求文件） */
  distributionSource: "IMF Data Portal";
  officialLandingPage: string;
  requestUrlTemplate: string;
  retrievalModePreference: "immutableEditionSpecific" | "sdmxEditionGuardedFallback";
  rawRepositoryPolicy: "externalOnly";
  attributionRequired: true;
}

/** 单条标准化 IMF 记录（§九 + §十）。 */
export interface ImfWeoStandardizedRecord {
  schemaVersion: string;
  sourceId: "IMF_WEO";
  distributionSource: string;
  compilationSource: string;
  upstreamOriginStatus: "official";
  sharedUpstreamOrigin: boolean;
  edition: "April 2026";
  publicationDate: "2026-04-14";
  structureVersion: "9.0.0";
  sourceIndicatorCode: "NGDP_RPCH";
  canonicalIndicatorId: "gdpGrowth";
  country: string;
  sourceCountryCode: string;
  yearLabel: string;
  periodStartMonth: number | null;
  periodEndMonth: number | null;
  timeBasis: "calendarYear" | "fiscalYear" | "unverifiedCalendarAssumption";
  value: number | null;
  unit: "percent";
  frequency: "annual";
  derivationTypeRaw: string | null;
  statusClassification: "historicalOrEstimateUnknown";
  statusEvidence: string;
  rawSha256: string;
  retrievedAt: string;
  /** §十 国家时间口径字段 */
  yearLabelMeaning?: string;
  directSameLabelYearComparisonAllowed: boolean;
  exclusionReason?: string;
  /** §十一 取得 Table G 后启用；本阶段默认不设置 */
  withinLatestActualBoundary?: boolean;
}

/** 原始获取元数据（§五/§十五 报告字段）。 */
export interface ImfWeoAcquisitionMeta {
  retrievalMode: "immutableEditionSpecific" | "sdmxEditionGuardedFallback";
  httpStatus: number;
  contentType: string;
  contentDisposition: string | null;
  byteLength: number;
  rawSha256: string;
  publicationDate: string;
  updateDate: string | null;
  sdmxStructureVersion: string;
  retrievedAt: string;
  resolvedDownloadUrl?: string;
  redirectChain?: string[];
}

/**
 * backupRelationship 仅允许使用可被证据支持的值（§三）：
 * - separateConfiguredRoot：两个根显式分别配置（配置级事实，不声称卷独立）；
 * - sameVolumeBackupCopy：两党检为同一卷（如都在 D:），非独立存储；
 * - independentStorageUnverified：两卷不同（盘符不同，证据支持不同卷），但物理存储失效域未加密验证。
 * 严禁写 independentStorageVerified，除非存在可验证的不同存储失效域。
 */
export type BackupRelationship =
  | "separateConfiguredRoot"
  | "sameVolumeBackupCopy"
  | "independentStorageUnverified";

/** Git 内检索 manifest（§七）。新增双根独立备份字段（§二/§三/§八）。 */
export interface ImfWeoRetrievalManifest {
  schemaVersion: string;
  runId: string;
  retrievedAt: string;
  httpStatus: number;
  contentType: string;
  contentDisposition: string | null;
  byteLength: number;
  rawSha256: string;
  backupSha256: string;
  publicationDate: string;
  updateDate: string | null;
  editionGuardPassed: boolean;
  /** §二：raw 根规范化绝对路径（仓库外）。 */
  rawCacheRoot: string;
  /** §二：backup 根规范化绝对路径（仓库外，独立根，不得为 raw 子目录）。 */
  backupCacheRoot: string;
  /** §八：raw 写入后重新读取的绝对路径。 */
  rawAbsolutePath: string;
  /** §八：backup 写入后重新读取的绝对路径（位于 backup 根，非 raw 根子目录）。 */
  backupAbsolutePath: string;
  rawWriteOnceVerified: boolean;
  backupWriteOnceVerified: boolean;
  backupRelationship: BackupRelationship;
  /** 相对 raw 根的引用（不泄露绝对目录）。 */
  rawCachePathReference: string;
  /** 相对 backup 根的引用（不泄露绝对目录）。 */
  backupPathReference: string;
  responseSavedInGit: false;
  retrievalMode: "immutableEditionSpecific" | "sdmxEditionGuardedFallback";
  recordCount: number;
  countryRecordCounts: Record<string, number>;
}

export type RetrievalMode = "immutableEditionSpecific" | "sdmxEditionGuardedFallback";
