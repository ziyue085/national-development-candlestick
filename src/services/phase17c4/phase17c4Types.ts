// Phase 17C.4 types — CPS ASEC Microdata Construction Pilot.
export type Country = "USA";
export type Phase = "17C.4";

export type AllowedDecision =
  | "A. READY_FOR_EXPANDED_MULTIYEAR_MICRODATA_PILOT"
  | "B. READY_WITH_REFERENCE_HOUSEHOLD_ONLY"
  | "C. MICRODATA_CONSTRUCTION_PATH_BLOCKED"
  | "C. DATA_ACCESS_SUCCEEDED_AWAITING_PARSE_PILOT"
  | "D. REAL_RESULT_AVAILABLE_WITH_LIMITATIONS"
  | "E. INCOMPLETE_SCHEMA_OR_MAPPING_FAILURE"
  // Request G benchmark validation decisions
  | "A. PRETAX_AND_AFTERTAX_BENCHMARKS_VALIDATED"
  | "B. PRETAX_VALIDATED_AFTERTAX_REMAINS_CANDIDATE"
  | "C. PRETAX_CLOSE_REPLICATION_AFTERTAX_MAPPING_REQUIRES_REVISION"
  | "D. BENCHMARK_REPLICATION_FAILED"
  | "E. INCOMPLETE"
  // Phase closure decision (final closure audit)
  | "A. CLOSED_PASS_WITH_LIMITATIONS_PILOT_OBJECTIVES_MET";

export const ALLOWED_DECISIONS: AllowedDecision[] = [
  "A. READY_FOR_EXPANDED_MULTIYEAR_MICRODATA_PILOT",
  "B. READY_WITH_REFERENCE_HOUSEHOLD_ONLY",
  "C. MICRODATA_CONSTRUCTION_PATH_BLOCKED",
  "C. DATA_ACCESS_SUCCEEDED_AWAITING_PARSE_PILOT",
  "D. REAL_RESULT_AVAILABLE_WITH_LIMITATIONS",
  "E. INCOMPLETE_SCHEMA_OR_MAPPING_FAILURE",
  // Request G benchmark validation decisions
  "A. PRETAX_AND_AFTERTAX_BENCHMARKS_VALIDATED",
  "B. PRETAX_VALIDATED_AFTERTAX_REMAINS_CANDIDATE",
  "C. PRETAX_CLOSE_REPLICATION_AFTERTAX_MAPPING_REQUIRES_REVISION",
  "D. BENCHMARK_REPLICATION_FAILED",
  "E. INCOMPLETE",
  // Phase closure decision (final closure audit)
  "A. CLOSED_PASS_WITH_LIMITATIONS_PILOT_OBJECTIVES_MET",
];

export type Unknownable = boolean | null | "unknown" | "notVerified" | "notAvailable";

export interface AvailabilityCheck {
  year: number;
  surveyYear: number;
  incomeReferenceYear: number;
  role?: string;
  officialFileUrl?: string;
  officialDocumentationUrl?: string;
  downloadAttempted: boolean;
  downloadSucceeded: boolean;
  blockedByEnvironment: boolean;
  httpStatus: number | null;
  fileSize: number | null;
  sha256: string | null;
  retrievedAt: string | null;
  recordCount: number | null;
  parseSucceeded: boolean;
  note?: string;
}

export interface YearSelectionFile {
  schemaVersion: string;
  generatedAt: string;
  phase: Phase;
  country: Country;
  candidateCount: number;
  candidateYears: { year: number; surveyYear: number; incomeReferenceYear: number; role: string }[];
  selectedYears: number[];
  selectionReasons: Record<string, string>;
  rejectedYears: { year: number; reason: string; downloadAttempted: boolean; downloadSucceeded: boolean; blockedByEnvironment: boolean }[];
  availabilityChecks: AvailabilityCheck[];
  note?: string;
}

export interface FileRegistryEntry {
  year: number;
  surveyYear: number;
  incomeReferenceYear: number;
  officialFile: { url: string; fileType: string; machineReadable: boolean; officialSource: boolean; authorityRole: string };
  documentation: { url: string; fileType: string; authorityRole: string };
  downloadStatus: string;
  downloadAttempted: boolean;
  downloadSucceeded: boolean;
  blockedByEnvironment: boolean;
  httpStatus: number | null;
  fileSize: number | null;
  sha256: string | null;
  retrievedAt: string | null;
  recordCount: number | null;
  parseSucceeded: boolean;
  fullOfficialFileDownloaded: boolean;
  sampleOnly: boolean;
  columnSubsetCreated: boolean;
  note?: string;
}

export interface FileRegistryFile {
  schemaVersion: string;
  generatedAt: string;
  phase: Phase;
  country: Country;
  rawMicrodataCommitted: false;
  downloadedYearCount: number;
  entries: FileRegistryEntry[];
}

export interface VariableMappingEntry {
  year: string;
  officialVariableName: string;
  officialRecordType: string;
  concept: string;
  definitionVerified: boolean | "notVerified";
  ipumsHarmonizedVariable: string;
  ipumsMappingVerified: boolean;
  taxModelComponent?: boolean;
  cashTransfersIncluded?: boolean;
  noncashBenefitsIncluded?: boolean;
  refundableCredit?: boolean;
  cashTransfer?: boolean;
  noncashBenefit?: boolean;
  notes?: string;
  // Real 2024 column verification fields (optional, only set when parsed)
  column?: number;
  width?: number;
  recordType?: string;
  verifiedYear?: number;
}

export interface VariableMappingFile {
  schemaVersion: string;
  generatedAt: string;
  phase: Phase;
  country: Country;
  primaryAuthority: string;
  ipumsRole: string;
  ipumsOfficialSource: false;
  ipumsPrimaryEvidenceSource: false;
  ipumsMappingVerified: false;
  entries: VariableMappingEntry[];
}

export interface HouseholdConstructionFile {
  schemaVersion: string;
  generatedAt: string;
  phase: Phase;
  country: Country;
  recordLevel: string;
  personIdentifier: string;
  householdIdentifier: string;
  familyIdentifier: string;
  taxUnitIdentifier: string;
  householdReferencePersonRule: string;
  householdDeduplicationRule: string;
  oneRowPerHouseholdConstructed: boolean;
  duplicateHouseholdCount: number;
  taxUnitToHouseholdAggregationMethod: string;
  taxUnitsPerHouseholdDistribution: string;
  householdsWithMultipleTaxUnits: number;
  unmappedTaxUnits: number;
  duplicateTaxUnitAssignments: number;
  aggregationRuleVerified: boolean;
  verificationStatus: {
    householdLevelAggregationRuleVerified: boolean;
    householdDeduplicationRuleVerified: boolean;
    taxUnitToHouseholdAggregationVerified: boolean;
    weightApplicationRuleVerified: boolean;
  };
  note?: string;
}

export interface YearlyPilotYearEntry {
  // Real entries (realData=true) or synthetic entries (isSynthetic=true)
  isSynthetic?: boolean;
  realData?: boolean;
  synthetic?: boolean;
  fixture?: boolean;
  notOfficialData?: boolean;
  notUSDescriptiveResult?: boolean;
  year?: number;
  surveyYear?: number;
  incomeReferenceYear?: number;
  status?: string;
  reason?: string;
  householdRecordCount: number | null;
  validPreTaxHouseholdCount: number | null;
  validAfterTaxHouseholdCount: number | null;
  weightedPopulationEstimate: number | null;
  preTaxWeightedMean: number | null;
  preTaxWeightedMedian: number | null;
  afterTaxWeightedMean: number | null;
  afterTaxWeightedMedian: number | null;
  medianTaxAndCreditAdjustment: number | null;
  negativeAfterTaxResourceCount: number | null;
  missingAfterTaxResourceCount: number | null;
  // Real 2024 parse additional fields
  officialFile?: string;
  sha256?: string;
  parseTimestamp?: string;
  familyRecordCount?: number;
  personRecordCount?: number;
  totalRecords?: number;
  householdsBuilt?: number;
  personOrphans?: number;
  familyOrphans?: number;
  householdsWithPositiveWeight?: number;
  householdsWithZeroWeight?: number;
  preTaxUnweightedMean?: number;
  preTaxUnweightedMedian?: number;
  afterTaxUnweightedMean?: number;
  afterTaxUnweightedMedian?: number;
  meanTaxAndCreditAdjustment?: number;
  zeroAfterTaxResourceCount?: number;
  primaryHouseholdWeightField?: string;
  personWeightField?: string;
  weightAppliedOncePerHousehold?: boolean;
  householdIdentifier?: string;
  personToHouseholdLink?: string;
  familyToHouseholdLink?: string;
  personToFamilyLink?: string;
  PF_SEQ_isNotHouseholdLink?: boolean;
  afterTaxFormula?: string;
  aBDoubleCountGuard?: string;
  taxUnitDedupRule?: string;
  negativeAfterTaxNotTruncated?: boolean;
  missingTaxNotZero?: boolean;
  rawDataStoredOutsideRepository?: boolean;
  rawDataTrackedByGit?: boolean;
}

export interface YearlyPilotResultFile {
  schemaVersion: string;
  generatedAt: string;
  phase: Phase;
  country: Country;
  realDataObtained: boolean;
  demonstrationLabel: string;
  demonstrationNote?: string;
  // Real-year result slots. EMPTY because no official file was obtained; a
  // synthetic fixture must never be placed here.
  realYearResults: YearlyPilotYearEntry[];
  // Synthetic-fixture demonstration results. Each entry is explicitly tagged
  // synthetic / fixture / notOfficialData / notUSDescriptiveResult.
  syntheticFixtureResults: Record<string, unknown>[];
}

export interface ComparabilityEntry {
  year: number;
  surveyYear: number;
  incomeReferenceYear: number;
  variableDefinitionStatus: string;
  taxModelVersionStatus: string;
  recordLayoutStatus: string;
  surveyComparability: string;
  comparabilityStatus: string;
}

export interface ComparabilityAssessmentFile {
  schemaVersion: string;
  generatedAt: string;
  phase: Phase;
  country: Country;
  crossYearComparabilityVerified: boolean;
  overall: string;
  entries: ComparabilityEntry[];
  note?: string;
}

export interface Phase17c4Status {
  selectedYearCount: number;
  downloadedYearCount: number;
  realParsedYearCount: number;
  // Legacy aggregate fields — deprecated. They must stay false because no REAL
  // data was processed; only a synthetic fixture succeeded. Do NOT let them be
  // set true by synthetic success alone (see legacyAggregateFieldDeprecated).
  householdConstructionSucceeded: boolean;
  weightedMedianCalculated: boolean;
  legacyAggregateFieldDeprecated: boolean;
  methodologyPipelineVerified: boolean;
  householdLevelAggregationRuleVerified: boolean;
  taxUnitToHouseholdAggregationVerified: boolean;
  weightApplicationRuleVerified: boolean;
  formalWeightedMedianSeriesVerified: boolean;
  crossYearComparabilityVerified: boolean;
  expandedMultiyearPilotEligible: boolean;
  formalLongRunSeriesEligible: boolean;
  verifiedDisposableResourceSeriesAvailable: boolean;
  formalResidualPurchasingPowerEligible: boolean;
  rawMicrodataCommitted: boolean;
  doubleCountingAuditCompleted: boolean;
  doubleCountingRisks: string[];
  // Real official microdata status. realOfficialMicrodataDownloaded etc. are set
  // true ONLY after the genuine official file was obtained + identity verified.
  realOfficialMicrodataDownloadAttempted: boolean;
  realOfficialMicrodataDownloaded: boolean;
  realOfficialMicrodataFileIdentityVerified: boolean;
  realOfficialMicrodataParsed: boolean;
  realOfficialRecordLayoutVerified: boolean;
  realOfficialVariableMappingVerified: boolean;
  realOfficialHouseholdIdentifierVerified: boolean;
  realOfficialTaxVariableMappingVerified: boolean;
  realOfficialWeightVariableVerified: boolean;
  // Real official documentation status (downloaded + identity verified this round)
  realOfficialDocumentationDownloaded: boolean;
  realOfficialDocumentationIdentityVerified: boolean;
  // Data-access retry + pre-parse audit status
  realDataAccessRetrySucceeded: boolean;
  realOfficialDataAccessAuditCompleted: boolean;
  realDataAccessAuditEligibleForParsePilot: boolean;
  // Real computation status (all false: engine never ran on real data)
  realHouseholdConstructionSucceeded: boolean;
  realHouseholdDeduplicationVerified: boolean;
  realTaxUnitToHouseholdAggregationSucceeded: boolean;
  realTaxUnitToHouseholdAggregationVerified: boolean;
  realWeightApplicationSucceeded: boolean;
  realWeightApplicationRuleVerified: boolean;
  realWeightedMeanCalculated: boolean;
  realWeightedMedianCalculated: boolean;
  realAfterTaxResourceCalculated: boolean;
  // Synthetic fixture status (true: engine proven on synthetic demo only)
  syntheticFixtureUsed: boolean;
  syntheticFixtureOnly: boolean;
  syntheticPipelineValidationPassed: boolean;
  syntheticHouseholdConstructionSucceeded: boolean;
  syntheticWeightedMeanCalculated: boolean;
  syntheticWeightedMedianCalculated: boolean;
  syntheticAfterTaxBridgeCalculated: boolean;
  // Outbound result eligibility (all false: no real result may be published)
  realMicrodataResultAvailable: boolean;
  descriptiveUSResultEligible: boolean;
  descriptiveSubgroupResultEligible: boolean;
  crossYearUSComparisonEligible: boolean;
  // Blocker status
  blockedByDataAccess: boolean;
  blockedByMethodDefect: boolean;
  blockedByEnvironment: boolean;
  realDataMethodValidationCompleted: boolean;
  commitEligible: boolean;
  commitPerformed: boolean;
  // Request G — benchmark validation fields
  rawHouseholdRecordCount?: number;
  asecAnalysisHouseholdCount?: number;
  structuralZeroWeightRecordCount?: number;
  structuralZeroWeightRecordsExcludedFromIncomeDistribution?: boolean;
  preTaxBenchmarkReplicationCompleted?: boolean;
  preTaxBenchmarkReplicationPassed?: boolean;
  preTaxDirectWeightedMedian?: number;
  preTaxGroupedInterpolatedMedian?: number;
  candidateAfterTaxResourceConceptStatus?: string;
  officialAfterTaxResourceReplicated?: boolean;
  afterTaxBridgeExternallyValidated?: boolean;
  requestGValidationPassed?: boolean;
  preTaxCloseReplicationAchieved?: boolean;
  preTaxExactOrRoundingReplicationAchieved?: boolean;
  bestBenchmarkMatchingCandidate?: string;
  taxUnitAggregationFullyVerified?: boolean;
  officialAfterTaxFormulaVerified?: boolean;
  candidateAfterTaxVariantsCalculated?: boolean;
  // Request H — tax-unit aggregation audit fields
  requestHDecision?: string;
  requestHFinalRating?: string;
  requestHAuditCompleted?: boolean;
  officialTaxUnitMappingVerified?: boolean;
  duplicateCarrierMechanismVerified?: boolean;
  reportedDuplicateTaxVectorHouseholdCount?: number;
  reportedAllZeroDuplicateHouseholdCount?: number;
  reportedNonZeroDuplicateHouseholdCount?: number;
  correctedGenuineNonZeroVectorRepeatHouseholdCount?: number;
  correctedGenuineNonZeroVectorRepeatShareOfAnalysis?: number;
  federalIncomeTaxAggregationRule?: string;
  stateIncomeTaxAggregationRule?: string;
  payrollTaxAggregationRule?: string;
  refundableCreditAggregationRule?: string;
  preregisteredValidationRule?: string;
  officialAfterTaxMedian?: number;
  requestHBridge1DifferenceFromOfficial?: number;
  requestHBridge2DifferenceFromOfficial?: number;
  taxUnitIdentificationFields?: string[];
  candidateAggregationRules?: Array<{
    ruleName: string;
    bridge1Median: number;
    bridge2Median: number;
    affectedHouseholds: number;
  }>;
  // Phase closure (final closure audit) fields
  fieldLayeredAggregationVerified?: boolean;
  pilotObjectivesMet?: boolean;
  singleYearRealParsePilotCompleted?: boolean;
  closureDoesNotImplyPublicationEligibility?: boolean;
  closureDoesNotImplyFormalSeriesEligibility?: boolean;
  closureDoesNotImplyOfficialDisposableIncomeReplication?: boolean;
  nextEligibleStep?: string;
  CLOSED: boolean;
}

export interface Phase17c4Result {
  schemaVersion: string;
  phase: Phase;
  country: Country;
  generatedAt: string;
  finalRating: string;
  decision: AllowedDecision;
  decisionRationale: string;
  // Request H — top-level audit decision + rating
  requestHDecision?: string;
  requestHFinalRating?: string;
  status: Phase17c4Status;
  // Fixed limitations carried from Phase 17C.3 (must stay false)
  weightedMedianTechnicallyConstructible: boolean;
  householdLevelAggregationRuleVerified: boolean;
  formalWeightedMedianSeriesVerified: boolean;
  formalLongRunSeriesEligible: boolean;
  fullHistoricalConstructionEligible: boolean;
  verifiedDisposableResourceSeriesAvailable: boolean;
  priority1DirectSeriesVerified: boolean;
  formalResidualPurchasingPowerEligible: boolean;
  independentValidationSourceCount: number;
  resourceConceptUsed: string;
  resourceConceptNotClaimed: string;
  bridgeFormula: string;
  componentsIncluded: string[];
  componentsExcluded: string[];
  sharedUpstreamRisks: string[];
  forbiddenActionsNotTaken: string[];
  // Blocker classification + commit-state fields
  primaryBlocker: string;
  blockedByDataAccess: boolean;
  blockedByMethodDefect: boolean;
  blockedByEnvironment: boolean;
  realDataMethodValidationCompleted: boolean;
  infrastructureCommitCompleted: boolean;
  phaseClosed: boolean;
  commitEligible: boolean;
  commitPerformed: boolean;
  CLOSED: boolean;
}

export interface DataAccessAuditFile {
  schemaVersion: string;
  generatedAt: string;
  phase: Phase;
  country: Country;
  surveyYear: number;
  incomeReferenceYear: number;
  microdata: {
    officialUrl: string;
    fileName: string;
    fileType: string;
    sizeBytes: number;
    sha256: string;
    retrievedAt: string;
    obtainedVia: string;
    htmlErrorPageDetected: boolean;
    repoExternallyStored: boolean;
    rawDataNotCommitted: boolean;
    zipEntry: { name: string; compressedSize: number; uncompressedSize: number };
    datFile: { name: string; sizeBytes: number; sha256: string; extractedTo: string };
  };
  documentation: {
    pdf: { fileName: string; sizeBytes: number; sha256: string };
    hhldfmt: { fileName: string; sizeBytes: number; sha256: string };
    famlfmt: { fileName: string; sizeBytes: number; sha256: string };
    persfmt: { fileName: string; sizeBytes: number; sha256: string };
  };
  structureAudit: {
    recordTypes: { kind: "household" | "family" | "person"; marker: string; width: number; count: number }[];
    totalRecords: number;
    emptyLines: number;
    abnormalLengthRecords: number;
    binaryOrNullBytes: boolean;
    htmlContentDetected: boolean;
    widthsMatchOfficialFormat: boolean;
  };
  fieldMappingAudit: {
    householdIdentifier: { variable: string; column: number; width: number; verified: boolean };
    householdWeight: { variable: string; column: number; width: number; verified: boolean };
    householdIncome: { variable: string; column: number; width: number; verified: boolean };
    householdPersonLink: { personVariable: string; householdVariable: string; verified: boolean };
    familyHouseholdLink: { familyVariable: string; householdVariable: string; verified: boolean };
    personIncome: { variable: string; column: number; width: number; verified: boolean };
    personTaxFields: { variable: string; column: number; width: number }[];
    note: string;
  };
  parsePilotEligibility: {
    eligible: boolean;
    decision: string;
    rationale: string;
    nextStep: string;
    mustNotDo: string[];
  };
  note: string;
}

export type ValidationResult = { ok: boolean; errors: string[] };
