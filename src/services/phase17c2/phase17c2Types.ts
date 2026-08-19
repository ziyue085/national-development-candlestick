// Phase 17C.2 types — USA Household Residual Purchasing Power Framework Preregistration.
export type Country = "USA";
export type Phase = "17C.2";

export type AllowedDecision =
  | "A. READY_FOR_USA_DISPOSABLE_RESOURCE_METADATA_PILOT"
  | "B. READY_FOR_ESSENTIAL_COST_SOURCE_PILOT"
  | "C. READY_FOR_PARALLEL_INCOME_AND_COST_METADATA_PILOT"
  | "D. FRAMEWORK_COMPLETED_DATA_NOT_READY"
  | "E. REVISION_REQUIRED"
  | "F. BLOCKED";

export const ALLOWED_DECISIONS: AllowedDecision[] = [
  "A. READY_FOR_USA_DISPOSABLE_RESOURCE_METADATA_PILOT",
  "B. READY_FOR_ESSENTIAL_COST_SOURCE_PILOT",
  "C. READY_FOR_PARALLEL_INCOME_AND_COST_METADATA_PILOT",
  "D. FRAMEWORK_COMPLETED_DATA_NOT_READY",
  "E. REVISION_REQUIRED",
  "F. BLOCKED",
];

export interface HouseholdScenario {
  scenarioId: "A" | "B" | "C" | "D";
  householdType: string;
  label: string;
  adultCount: number;
  childCount: number;
  childAgeGroup: "preschool" | "schoolAge" | null;
  housingTenure: "renter";
  geographicScope: "nationalAverageScenario";
  regionalRepresentative: false;
  incomeEarnerStructure: string;
  childcareApplicable: boolean;
  childcareBaseline?: string;
  applicableEssentialCosts: string[];
}

export interface HouseholdScenariosFile {
  schemaVersion: string;
  generatedAt: string;
  country: Country;
  geographicScope: "nationalAverageScenario";
  regionalVariationCaptured: false;
  scenarios: HouseholdScenario[];
  separationRule: string;
}

export interface IncomePriority {
  level: 1 | 2 | 3 | 4;
  concept: string;
  afterTax: boolean | null;
  isVerifiedDisposable?: boolean;
  role?: string;
  restriction?: string;
  source?: string;
  status: string;
  note?: string;
}

export interface IncomeConceptHierarchyFile {
  schemaVersion: string;
  generatedAt: string;
  country: Country;
  idealIncomeConcept: Record<string, boolean | string>;
  priorities: IncomePriority[];
  currentKnownData: {
    series: string;
    definition: string;
    taxStatus: string;
    disposable: boolean;
    noncashBenefitsExcluded: boolean;
    verifiedStartYear: number;
  };
  // §二 post-commit source-semantics: count of directly-available, long-run comparable,
  // verified median post-tax household income series registered as a Priority-1 source.
  priority1VerifiedSourceCount: number;
  fixedRulings: string[];
}

export interface EssentialCostCategory {
  id: string;
  name: string;
  inCore: boolean;
  scenarioDependent?: boolean;
  inCoreWhenApplicable?: boolean;
  deductedOnlyWhenChildren?: boolean;
  baseline?: string;
  distinction?: string[];
  corePreference?: string;
  includes?: string[];
  excludes?: string[];
  forbiddenMix?: string[];
  auditCandidates?: string[];
  doubleCountingCheckRequired?: boolean;
  heterogeneityFlag?: string;
  subtypes?: string[];
  sensitivities?: string[];
  positioning?: string;
  necessityRationale?: string[];
  opportunityCostNote?: string;
  notes?: string;
}

export interface EssentialCostBoundariesFile {
  schemaVersion: string;
  generatedAt: string;
  country: Country;
  coreEssentialCost: {
    definition: string;
    versionAllowed: string;
    categories: EssentialCostCategory[];
  };
  extendedEssentialCost: {
    defined: boolean;
    allowedInV1: boolean;
    mergeRule: string;
    candidates: string[];
  };
  mergeRule: string;
}

export interface SourceRegistryEntry {
  sourceId: string;
  name: string;
  category: "income" | "essentialCost";
  subCategory: string | null;
  agency: string;
  tier: 1 | 2 | 3 | 4 | 5;
  median: boolean | null;
  afterTax: boolean | null;
  cashTransferAdjusted: boolean | null;
  householdLevel: boolean | null;
  householdSizeAdjusted: boolean | null;
  historyStartYear: number | null;
  breakpoints: string | null;
  publicAccess: boolean | null;
  nonOfficialSupplementarySource: boolean;
  confidenceLevel: string;
  notes: string;
  // ---- §一 CBO post-tax distributional semantics ----
  afterTaxDistributionalHouseholdResourceSource?: boolean;
  meansTestedTransfersIncluded?: boolean;
  federalTaxesIncluded?: boolean;
  distributionalGroupsAvailable?: boolean;
  averageWithinGroupsCommon?: boolean;
  medianHouseholdSeriesDirectlyAvailable?: boolean;
  directPriority1SeriesVerified?: boolean;
  microsimulationOrDistributionalEstimate?: boolean;
  // ---- §二 CPS ASEC observed-vs-modeled post-tax layering ----
  observedSurveyMoneyIncome?: { preTax: boolean; directlyReported: boolean };
  modeledPostTaxIncome?: { taxesAndCreditsImputed: boolean; directlyObserved: boolean; modelDependent: boolean };
  postTaxMedianHouseholdIncomeConceptExists?: boolean;
  longRunComparablePostTaxMedianSeriesVerified?: boolean;
  taxModelMetadataAuditRequired?: boolean;
  modelVersionStabilityAuditRequired?: boolean;
  priority1VerifiedSourceCount?: number;
  // ---- §三 CEX unit-of-analysis / statistic-type lock ----
  unitOfAnalysis?: string;
  statisticType?: string;
  observedExpenditureStructure?: boolean;
  normativeLivingBasket?: boolean;
  medianTypicalHouseholdCost?: boolean;
  // ---- §四 MEPS household/person-paid medical cost lock ----
  householdOrPersonPaidMedicalCostCandidate?: boolean;
  outOfPocketMedicalCostCandidate?: boolean;
  nationalHealthcareExpenditure?: boolean;
  thirdPartyPaymentsNotHouseholdOutOfPocket?: boolean;
  householdMedicalCostSubtypesToDistinguish?: string[];
}

export interface SourceFeasibilityRegistryFile {
  schemaVersion: string;
  generatedAt: string;
  country: Country;
  auditType: string;
  fullSeriesDownloaded: false;
  tierDefinitions: Record<string, string>;
  rule: string;
  sources: SourceRegistryEntry[];
}

export interface DataContractField {
  name: string;
  type: string;
  unit: string;
  required: boolean;
}

export interface CalculationContractFile {
  schemaVersion: string;
  generatedAt: string;
  country: Country;
  formulas: Record<string, string>;
  note: string;
  paths: Record<string, { name: string; formula: string; then?: string }>;
  forbidden: string[];
  priceBasisRequiredFields: string[];
  negativeHandling: {
    preserveNegative: boolean;
    truncateToZero: boolean;
    negativeMeaning: string;
    essentialCostCoverageRatio: string;
  };
  outputs: string[];
  v1Constraint: string;
  dataContract: DataContractField[];
  estimationRules: {
    forbidden: string[];
    requiredWhenEstimated: string[];
  };
}

export interface NdriModulePositioningFile {
  schemaVersion: string;
  generatedAt: string;
  country: Country;
  moduleLevel: string;
  chinesePositioning: string;
  isFullNdri: boolean;
  isCompleteNdri: boolean;
  supports: string[];
  doesNotSupport: string[];
  forbiddenOutputs: string[];
  notEqualToList: string[];
  futureCandidates: string[];
  notes: string;
}

export interface DoubleCountingRulesFile {
  schemaVersion: string;
  generatedAt: string;
  country: Country;
  doubleCountingAuditCompleted: false;
  doubleCountingRisks: { risk: string; action: string; status: string }[];
  note: string;
}

export interface Phase17c2Status {
  phase17c2Completed: boolean;
  phase17c2FrameworkPreregistered: boolean;
  householdScenariosDefined: boolean;
  incomeConceptHierarchyDefined: boolean;
  coreEssentialCostDefined: boolean;
  extendedEssentialCostDefined: boolean;
  calculationContractDefined: boolean;
  sourceFeasibilityAuditCompleted: boolean;
  doubleCountingRulesDefined: boolean;
  ndriModulePositioningDefined: boolean;

  disposableResourceSeriesVerified: boolean;
  verifiedDisposableResourceSeriesAvailable: boolean;
  priority1DirectSeriesVerified: boolean;
  incomeSideRequiresTaxModelAndComparabilityAudit: boolean;
  essentialCostSeriesBuilt: boolean;
  residualPurchasingPowerCalculated: boolean;
  regionalVariationCaptured: boolean;
  normativeLivingBasketDefined: boolean;
  welfareRatioEligible: boolean;
  laborDaysEligible: boolean;
  ndriEligible: boolean;
  formalFrontendIntegrationEligible: boolean;
  formalScoreEligible: boolean;
  rankingEligible: boolean;
  phase17c2Committed: boolean;
  phase17c2Closed: boolean;
}

export interface Phase17c2Result {
  schemaVersion: string;
  phase: Phase;
  country: Country;
  generatedAt: string;
  finalRating: string;
  decision: AllowedDecision;
  decisionRationale: string;
  status: Phase17c2Status;
  commitEligible: boolean;
  commitPerformed: boolean;
  CLOSED: boolean;
  forbiddenDecisionsNotTaken: string[];
  sourceFeasibilityAuditSummary: Record<string, unknown>;
}

export type ValidationResult = { ok: boolean; errors: string[] };
