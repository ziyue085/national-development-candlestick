// Phase 17C.1 types — USA Parallel Resource Path Metadata Audit and Minimal Pilot.
export type RouteId = "A" | "B" | "C";
export type Country = "USA";

export interface SourceRegistryEntry {
  seriesId: string;
  source: string;
  country?: string;
  requestUrlOrMechanism: string;
  retrievalDate: string;
  publicationOrVintage?: string;
  frequency: string;
  unit: string;
  seasonalAdjustment?: string;
  sha256?: string;
  rowCount?: number;
  startDate?: string;
  endDate?: string;
  licenseOrUseNote?: string;
  role: string;
  nominal?: boolean;
  real?: boolean;
  statistic?: string;
  population?: string;
  incomeConcept?: string;
  taxStatus?: string;
  median?: boolean;
  unitOfAnalysis?: string;
  deflatorType?: string;
  measure?: string;
  includesNPISH?: boolean;
  sampleDownloaded?: boolean;
  downloadFailed?: boolean;
  failureReason?: string;
  concept?: string;
  accessMechanismIdentified?: boolean;
  accessAttempted?: boolean;
  downloadSucceeded?: boolean;
  httpStatus?: number;
  blockedByEnvironmentOrUpstreamGateway?: boolean;
}

export interface SourceRegistry {
  country: Country;
  generatedAt: string;
  storageLocation: string;
  sources: SourceRegistryEntry[];
}

export interface RouteAMetadata {
  route: "A";
  title: string;
  series: string;
  confirmedFacts: {
    nominal: boolean;
    real: boolean;
    statistic: string;
    unit: string;
    population: string;
    householdResource: boolean;
    allWorkers: boolean;
    median: boolean;
    frequency: string;
    seasonalAdjustment: string;
    verifiedStartYear: number;
  };
  dataQualityCaveats: { year: number; issue: string; note: string }[];
  deflatorCandidates: {
    id: string; name: string; coveragePopulation: string; weightSource: string;
    method: string; housing: string; medical: string; revisionMechanism: string;
    availableYears: string; populationMatchWithAHETPI: string;
  }[];
  chosenDeflator: string;
  primaryDeflatorCandidate: string;
  primaryDeflatorPopulationMatchStatus: string;
  deflatorChoiceRationale: string;
  deflatorSensitivityComputed: boolean;
  deflatorSensitivityFile: string;
  forbiddenMislabels: string[];
  baseYear: number;
  aggregationMethod: string;
  seasonalAdjustmentRule: string;
  missingMonthRule: string;
  revisionPolicy: string;
  sensitivityProvided: string[];
}

export interface DeflatorSensitivityFile {
  route: "A";
  series: string;
  baseYear: number;
  indexBasis: string;
  method: string;
  computedNotJustMetadataCompared: boolean;
  deflators: {
    id: string; name: string; index2024_1984base: number;
    cumulativeChangePct1984to2024: number | null;
    primaryDeflatorCandidate: boolean; populationMatchStatus: string; populationMatchNote: string;
  }[];
  pairwiseTerminalDifference2024_1984base: Record<string, number>;
  directionAgreementAcrossThreeDeflators: {
    rangeLabel: string;
    range: { start: number; end: number };
    denominatorNote: string;
    yearsCompared: number;
    yearsAllThreeSameSign: number;
    agreementRate: number;
  };
  largestAnnualGrowthDifferencePct: {
    year: number | null;
    v: number;
    unit: string;
    rangeLabel: string;
    note: string;
  };
  studyRange1984to2024: {
    range: { start: number; end: number };
    yoyComparisonYears: { start: number; end: number };
    denominatorNote: string;
    yearsCompared: number;
    yearsAllThreeSameSign: number;
    agreementRate: number;
    largestAnnualGrowthDifferencePct: { year: number | null; v: number; unit: string };
  };
  chosenPrimaryDeflator: string;
  chosenPrimaryRationale: string;
}

export interface RouteBBreak {
  breakYear: number;
  reflectedIncomeYear: number;
  breakType: string;
  description: string;
  comparabilityImpact: string;
  comparabilityStatus: string;
  officialAdjustmentAvailable: boolean;
  officialAdjustedSeriesUsed: boolean;
  recommendedHandling: string;
}
export interface RouteBMetadata {
  route: "B";
  title: string;
  series: string;
  confirmedFacts: {
    incomeConcept: string; taxStatus: string; median: boolean; unitOfAnalysis: string;
    real: boolean; disposableIncomeVerified: boolean; postTaxIncome: boolean;
    noncashBenefitsIncluded: boolean; verifiedStartYear: number; priceBasis: string; source: string;
  };
  priceBasis: string;
  baseYearOrChainYear: number;
  breakAudit: RouteBBreak[];
  breakAuditMethod: string;
  observedAnomalies: { year: number; note: string }[];
  forbiddenMislabels: string[];
  annualSeriesBuild: string;
}

export interface RouteCMetadata {
  route: "C";
  title: string;
  primarySource: {
    seriesId: string; source: string; measure: string; frequency: string; unit: string;
    seasonalAdjustment: string; unitOfAnalysis: string; includesNPISH: boolean; real: boolean;
    singleSource: boolean; annualAggregationMethod: string; ruling: string;
    crossSourceValidated: boolean; independentlyConfirmed: boolean;
  };
  intendedIndependentValidationSource: {
    seriesId: string; source: string; measure: string; frequency: string; unit: string;
    unitOfAnalysis: string; includesNPISH: boolean;
    accessMechanismIdentified: boolean; accessAttempted: boolean; downloadSucceeded: boolean;
    downloadFailed: boolean; httpStatus: number; blockedByEnvironmentOrUpstreamGateway: boolean;
    failureReason: string;
  };
  validationStatus: {
    routeCCrossSourceAuditCompleted: boolean;
    routeCIndependentValidationSourceDownloaded: boolean;
    routeCIndependentValidationBlockedByEnvironment: boolean;
    routeCInternalConsistencyCheckCompleted: boolean;
    routeCInternalConsistencyCheckType: string;
  };
  decision: string;
  conceptComparabilityNote: string;
  internalConsistencyCheck: {
    method: string; purpose: string; checkType: string; isIndependentCrossSource: boolean;
    reason: string; judgment: string; priorMislabelCorrected: string;
  };
  forbiddenMislabels: string[];
  interpretation: string;
}

export interface RouteCLineageAudit {
  route: "C";
  subject: string;
  computationChain: {
    inputs: { file: string; seriesId: string; source: string; role: string; unit: string; nominalRealOrPriceIndex: string; frequency: string }[];
    step1_perCapitaNominal: string;
    step2_frequencyConversion: string;
    step3_unitConversion: string;
    step4_deflation: string;
    step5_baseYearHandling: string;
    step6_indexing: string;
    step7_comparisonFields: string;
  };
  questionsAnswered: {
    doesItReadOrReuseA794RX0Q048SBEA: boolean;
    doesItReuseAnyDerivativeOfA794RX0Q048SBEA: boolean;
    doesItUseAnyPcePriceIndex: boolean;
    pceInputType: string;
    popthmUnit: string;
    comparisonMode: string;
  };
  realReconstructionProduced: boolean;
  realReconstructionRationale: string;
  independenceRuling: {
    isIndependentCrossSource: boolean;
    reason: string;
    correctClassification: string;
    priorMislabelCorrected: string;
  };
  measuredConsistency: {
    overlapYears: number;
    directionAgreementRate: number;
    meanAbsYoYDiffPct: number;
    maxYoYDiff: { year: number | null; v: number };
    interpretation: string;
  };
}

export interface ExpenditureStructureMetadata {
  title: string;
  cex: {
    statisticalUnit: string; mainOutput: string; groupings: string[];
    interviewSurvey: string; diarySurvey: string; combination: string;
  };
  beaPce: { type: string; isTypicalHousehold: boolean; suitableForHouseholdBasket: boolean };
  answers: Record<string, string>;
  fixedPrinciple: string;
  normativeBasketWarning: string;
  type2SuitableForDescriptiveStructure: boolean;
  type2SuitableForNormativeBasket: boolean;
}

export interface NormalizedAnnualRecord {
  country: Country;
  year: number;
  route: RouteId;
  seriesId: string;
  source: string;
  rawValue: number | null;
  rawUnit: string;
  nominalOrReal: "nominal" | "real";
  priceBasis: string;
  baseYear: number;
  aggregationMethod: string;
  populationCoverage: string;
  statisticType: string;
  unitOfAnalysis: string;
  taxTreatment: string;
  transferTreatment: string;
  geographicCoverage: string;
  comparabilityStatus: string;
  breakFlag: boolean;
  breakReason: string | null;
  missingReason: string | null;
  sourceVintage: string;
  retrievedAt: string;
  // route-specific optional fields
  realWageIndexCPIW?: number;
  realWageIndexCPIU?: number;
  realWageIndexPCE?: number;
  realWage1984usdCPIW?: number;
  index1984base?: number;
  reconstructionRealPcePc?: number | null;
  reconstructionIndex1984base?: number | null;
  // Route A 2020 anomaly (structured)
  anomalyFlag?: boolean;
  anomalyType?: string | null;
  directWelfareImprovementConclusionAllowed?: boolean | null;
  // Route B break structure
  breakComparabilityImpact?: string | null;
  officialAdjustedSeriesUsed?: boolean | null;
}

export interface CommonRangeFile {
  routeAFullRange: { start: number; end: number; years: number };
  routeBFullRange: { start: number; end: number; years: number };
  routeCFullRange: { start: number; end: number; years: number };
  threeRouteCommonRange: { start: number; end: number; years: number };
  note: string;
}

export interface CrossSourceAuditFile {
  auditType: string;
  primarySource: string;
  internalConsistencyCheckSource: string;
  internalConsistencyCheckType: string;
  isIndependentCrossSource: boolean;
  intendedIndependentValidation: string;
  overlapYears: number;
  internalDirectionAgreementRate: number;
  internalMeanAbsDiffPct: number;
  internalMaxDiff: { year: number | null; v: number };
  comparabilityJudgment: string;
  routeCCrossSourceAuditCompleted: boolean;
  routeCIndependentValidationSourceDownloaded: boolean;
  routeCIndependentValidationBlockedByEnvironment: boolean;
  routeCInternalConsistencyCheckCompleted: boolean;
  wdiStatus: {
    accessMechanismIdentified: boolean;
    accessAttempted: boolean;
    downloadSucceeded: boolean;
    httpStatus: number;
    blockedByEnvironmentOrUpstreamGateway: boolean;
  };
  recommendedHandling: string;
}

export interface Phase17c1Status {
  phase17c1Completed: boolean;
  phase17c1MetadataAuditCompleted: boolean;
  phase17c1MinimalPilotCompleted: boolean;
  phase17c1Committed: boolean;
  phase17c1Closed: boolean;
  routeAMetadataVerified: boolean;
  routeAAnnualSeriesBuilt: boolean;
  routeARealWageIndexBuilt: boolean;
  routeAAnalysisEligible: boolean;
  routeBMetadataVerified: boolean;
  routeBBreakAuditCompleted: boolean;
  routeBAnnualSeriesBuilt: boolean;
  routeBAnalysisEligible: boolean;
  routeCMetadataVerified: boolean;
  routeCAnnualSeriesBuilt: boolean;
  routeCPrimarySeriesBuilt: boolean;
  routeCSingleSourceDescriptiveEligible: boolean;
  routeCFormalThreeRouteAnalysisEligible: boolean;
  routeCCrossSourceAuditCompleted: boolean;
  routeCIndependentValidationSourceDownloaded: boolean;
  routeCIndependentValidationBlockedByEnvironment: boolean;
  routeCInternalConsistencyCheckCompleted: boolean;
  routeCInternalConsistencyCheckType: string;
  routeADeflatorSensitivityComputed: boolean;
  type2ExpenditureMetadataAuditCompleted: boolean;
  type2SuitableForDescriptiveStructure: boolean;
  type2SuitableForNormativeBasket: boolean;
  threeRouteCommonRangeCalculated: boolean;
  threeRouteDescriptiveComparisonEligible: boolean;
  priceSideAuditCompleted: boolean;
  inflationDeflatorAuditCompleted: boolean;
  expenditureStructureAuditCompleted: boolean;
  normativeBasketPriceAuditCompleted: boolean;
  normativeLivingBasketDefined: boolean;
  finalWageBasketPairingEligibility: boolean;
  welfareRatioEligible: boolean;
  laborDaysEligible: boolean;
  ndriEligible: boolean;
  formalFrontendIntegrationEligible: boolean;
  formalScoreEligible: boolean;
  rankingEligible: boolean;
}

export interface Phase17c1Result {
  phase: string;
  title: string;
  country: Country;
  generatedAt: string;
  status: Phase17c1Status;
  routeDecisions: { routeA: string; routeB: string; routeC: string };
  finalRating: string;
  decision: string;
  decisionRationale: string;
  routeCMetadataOnlyQualifier: string;
  routeCHonestSummary: string;
  commonRange: { start: number; end: number; years: number };
  recommendedNextRoute: string;
  commitEligible: boolean;
  commitPerformed: boolean;
  CLOSED: boolean;
  forbiddenDecisionsNotTaken: string[];
}

export type AllowedDecision =
  | "A. READY_FOR_THREE_ROUTE_DESCRIPTIVE_ANALYSIS"
  | "B. READY_FOR_ROUTE_A_AND_B_ANALYSIS_ROUTE_C_METADATA_ONLY"
  | "C. READY_FOR_ROUTE_B_ONLY"
  | "D. METADATA_AUDIT_COMPLETED_PILOT_NOT_READY"
  | "E. REVISION_REQUIRED"
  | "F. BLOCKED";

export const ALLOWED_DECISIONS: AllowedDecision[] = [
  "A. READY_FOR_THREE_ROUTE_DESCRIPTIVE_ANALYSIS",
  "B. READY_FOR_ROUTE_A_AND_B_ANALYSIS_ROUTE_C_METADATA_ONLY",
  "C. READY_FOR_ROUTE_B_ONLY",
  "D. METADATA_AUDIT_COMPLETED_PILOT_NOT_READY",
  "E. REVISION_REQUIRED",
  "F. BLOCKED",
];

export const FORBIDDEN_DECISIONS = [
  "READY_FOR_WELFARE_RATIO",
  "READY_FOR_LABOR_DAYS",
  "READY_FOR_LIVING_BASKET",
  "READY_FOR_NDRI",
  "READY_FOR_RANKING",
];
