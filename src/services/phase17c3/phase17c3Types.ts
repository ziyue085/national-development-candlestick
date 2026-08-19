// Phase 17C.3 types — USA After-Tax Household Resource Feasibility Audit.
export type Country = "USA";
export type Phase = "17C.3";

export type AllowedDecision =
  | "A. READY_FOR_MICRODATA_CONSTRUCTION_PILOT"
  | "B. READY_FOR_MODELED_REFERENCE_HOUSEHOLD_RESOURCE_PILOT"
  | "C. AFTER_TAX_HOUSEHOLD_RESOURCE_PATH_NOT_YET_VIABLE";

export const ALLOWED_DECISIONS: AllowedDecision[] = [
  "A. READY_FOR_MICRODATA_CONSTRUCTION_PILOT",
  "B. READY_FOR_MODELED_REFERENCE_HOUSEHOLD_RESOURCE_PILOT",
  "C. AFTER_TAX_HOUSEHOLD_RESOURCE_PATH_NOT_YET_VIABLE",
];

export type Unknownable = boolean | null | "unknown" | "notVerified" | "notAvailable";

export interface IpumsConvenienceMapping {
  authorityRole: "secondaryConvenienceMapping";
  officialSource: false;
  harmonizedSource: boolean;
  primaryEvidenceSource: false;
  ipumsMappingVerified: boolean;
  variableMappingPlaceholder?: string[];
  note?: string;
}

export interface SourceRegistryEntry {
  sourceId: string;
  sourceName: string;
  publisher: string;
  officialSource: boolean;
  sourceUrl: string;
  accessDate: string;
  fileType: string;
  machineReadable: boolean;
  downloadAttempted: boolean;
  downloadSucceeded: boolean;
  licenseOrTermsStatus: string;
  upstreamProvider: string;
  independentSourceGroup: string;
  sharedUpstreamOrigin?: string;
  isModelComponent?: boolean;
  evidenceUrl?: string;
  notes?: string;
  // Fix 4: Census official = primary evidence; IPUMS = secondary convenience mapping
  authorityRole?: "primary" | "secondaryConvenienceMapping" | "externalCalibration";
  primaryEvidenceSource?: boolean;
  ipumsConvenienceMapping?: IpumsConvenienceMapping;
  // Fix 3 + pre-commit semantic revision: granulated independence (independentSource binary removed)
  institutionallyIndependent?: boolean;
  rawDataIndependent?: boolean | "notVerified";
  methodologicallyIndependent?: boolean | "partial";
  externalInstitutionalBenchmark?: boolean;
  partiallyIndependentMethodologicalBenchmark?: boolean;
  independentRawDataValidation?: boolean;
  independentMicrodataValidation?: boolean;
  // Deprecated: do not use for counting. Kept only for back-compat detection.
  independentSource?: boolean;
  independentSourceFieldDeprecated?: boolean;
}

export interface SourceRegistryFile {
  schemaVersion: string;
  generatedAt: string;
  phase: Phase;
  country: Country;
  auditType: string;
  fullSeriesDownloaded: false;
  scopeNote?: string;
  sourceCount: number;
  institutionallyDistinctSourceCount: number;
  rawDataIndependentSourceCount: number | "notVerified";
  independentValidationSourceCount: number | "notVerified";
  sourceIndependenceMethod: string;
  independentSourceCountDeprecated?: boolean;
  entries: SourceRegistryEntry[];
}

export interface IncomeConceptEntry {
  sourceId: string;
  seriesOrVariable: string;
  incomeConcept: string;
  preTax: Unknownable;
  afterTax: Unknownable;
  cashTransfersIncluded: Unknownable;
  noncashBenefitsIncluded: Unknownable;
  taxCreditsIncluded: Unknownable;
  federalTaxesIncluded: Unknownable;
  stateTaxesIncluded: Unknownable;
  payrollTaxesIncluded: Unknownable;
  directlyReported: Unknownable;
  imputed: Unknownable;
  modeled: Unknownable;
  isVerifiedDisposable?: boolean;
  disposable?: boolean;
  modelEngine?: string;
  unitOfAnalysis: string;
  statisticType: string;
  weightAvailable: Unknownable;
  medianDirectlyAvailable: Unknownable;
  medianConstructible: Unknownable;
  // Fix 1: distinguish "math can compute weighted median" from "household unit verified"
  weightedMedianTechnicallyConstructible?: Unknownable;
  householdLevelAggregationRuleVerified?: Unknownable;
  formalWeightedMedianSeriesVerified?: Unknownable;
  notes?: string;
}

export interface IncomeConceptRegistryFile {
  schemaVersion: string;
  generatedAt: string;
  phase: Phase;
  country: Country;
  scopeNote?: string;
  entries: IncomeConceptEntry[];
}

export interface VerifiedBreak {
  year: number;
  breakType: string;
  verified: boolean;
  note?: string;
}

export interface CandidateComparabilityReviewYear {
  year: number;
  breakType: string;
  status: "unknownPendingAudit" | "candidateComparabilityReview";
  note?: string;
}

export interface CrossYearComparabilityEntry {
  sourceId: string;
  yearRangeClaimed: string;
  yearRangeVerified: string;
  variableNameStable: boolean;
  definitionStable: boolean;
  modelStable: boolean;
  methodBreaks: boolean;
  breakYears: string[];
  // Fix 2: reclassify breakpoints
  breakTypeEnum?: string[];
  verifiedTaxModelBreakYears?: number[];
  verifiedBreaks?: VerifiedBreak[];
  candidateComparabilityReviewYears?: CandidateComparabilityReviewYear[];
  comparabilityStatus: string;
  recommendedHandling: string;
}

export interface CrossYearComparabilityFile {
  schemaVersion: string;
  generatedAt: string;
  phase: Phase;
  country: Country;
  entries: CrossYearComparabilityEntry[];
}

export interface RouteAssessmentEntry {
  routeId: string;
  primaryRole: string;
  strengths: string[];
  limitations: string[];
  blockingIssues: string[];
  priorityLevel: number;
  pilotEligible: boolean;
  formalSeriesEligible: boolean;
  // Fix: route limitations
  pilotScope?: "smallScaleControlledPilot" | "modeledReferenceHouseholdPilot" | "notApplicable";
  formalLongRunSeriesEligible?: boolean;
  fullHistoricalConstructionEligible?: boolean;
  recommendedNextAction: string;
}

export interface RouteAssessmentFile {
  schemaVersion: string;
  generatedAt: string;
  phase: Phase;
  country: Country;
  note?: string;
  routes: RouteAssessmentEntry[];
}

export interface CostEndPlaceholderFile {
  schemaVersion: string;
  generatedAt: string;
  phase: Phase;
  country: Country;
  scope: string;
  metadataOnly: true;
  seriesBuilt: false;
  formalCostPilotStarted: false;
  note: string;
  categories: { id: string; name: string; candidateSourcesPlaceholder?: string[]; metadataOnly: true; seriesBuilt: false; scenarioDependent?: boolean }[];
  doubleCountingRiskPlaceholder: string[];
}

export interface Phase17c3Status {
  observedModeledBoundaryDocumented: boolean;
  crossYearComparabilityAudited: boolean;
  weightedMedianConstructible: boolean;
  // Fix 1: weighted-median vs household-unit verification
  weightedMedianTechnicallyConstructible?: boolean;
  householdLevelAggregationRuleVerified?: boolean;
  formalWeightedMedianSeriesVerified?: boolean;
  recordUnitVerified?: boolean | "partiallyVerified";
  taxUnitToHouseholdAggregationVerified?: boolean;
  householdDeduplicationRuleVerified?: boolean;
  weightApplicationRuleVerified?: boolean | "partiallyVerified";
  targetPopulationDefinitionVerified?: boolean;
  cboPositionConfirmed: boolean;
  cboIndependenceDocumented?: boolean;
  mehoinPositionConfirmed: boolean;
  censusOfficialPrimaryEvidenceConfirmed?: boolean;
  ipumsConvenienceMappingConfirmed?: boolean;
  afterTaxResourcePathViable: boolean;
  microdataConstructionPilotEligible: boolean;
  modeledReferenceHouseholdPilotEligible: boolean;
  verifiedDisposableResourceSeriesAvailable: false;
  priority1DirectSeriesVerified: false;
  formalResidualPurchasingPowerEligible: false;
  doubleCountingAuditRequired: boolean;
  fullSeriesDownloaded: false;
  costSeriesFormalBuilt: false;
  residualPurchasingPowerCalculated: false;
  formalFrontendIntegrationEligible: boolean;
  formalScoreEligible: boolean;
  rankingEligible: boolean;
  ndriEligible: boolean;
  commitEligible: boolean;
  commitPerformed: boolean;
  CLOSED: boolean;
}

export interface Phase17c3Result {
  schemaVersion: string;
  phase: Phase;
  country: Country;
  generatedAt: string;
  finalRating: string;
  decision: AllowedDecision;
  decisionRationale: string;
  status: Phase17c3Status;
  primaryRoute: string;
  secondaryCalibrationRoute: string;
  fallbackRoute: string;
  verifiedDisposableResourceSeriesAvailable: false;
  priority1DirectSeriesVerified: false;
  microdataConstructionPilotEligible: boolean;
  modeledReferenceHouseholdPilotEligible: boolean;
  afterTaxResourcePathViable: boolean;
  formalResidualPurchasingPowerEligible: false;
  // Fix: route limitations
  pilotScope?: "smallScaleControlledPilot" | "modeledReferenceHouseholdPilot" | "notApplicable";
  formalLongRunSeriesEligible?: boolean;
  fullHistoricalConstructionEligible?: boolean;
  sourceCount: number;
  institutionallyDistinctSourceCount: number;
  rawDataIndependentSourceCount: number | "notVerified";
  independentValidationSourceCount: number | "notVerified";
  sourceIndependenceMethod: string;
  independentSourceCountDeprecated?: boolean;
  independentSourceCount: number;
  sharedUpstreamOriginRisks: string[];
  fullSeriesDownloaded: false;
  forbiddenActionsNotTaken: string[];
  commitEligible: boolean;
  commitPerformed: boolean;
  CLOSED: boolean;
}

export type ValidationResult = { ok: boolean; errors: string[] };
