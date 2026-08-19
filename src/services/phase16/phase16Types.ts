/**
 * Phase 16 shared types and enums.
 *
 * Research-layer only. These types/values mirror the JSON schemas under
 * data/phase16/schemas and data/phase16/source-registry. They are NOT imported
 * by the formal frontend, scoring, OHLC, or K-line pipeline, and they must
 * never feed NDRI total-score computation.
 */

export const DATA_TYPES = [
  "observedOfficial",
  "officialBackcast",
  "historicalReconstruction",
  "proxyEstimate",
] as const;
export type DataType = (typeof DATA_TYPES)[number];

export const COMPARABILITY_STATUSES = [
  "fullyComparable",
  "conditionallyComparable",
  "limitedComparability",
  "notDirectlyComparable",
] as const;
export type ComparabilityStatus = (typeof COMPARABILITY_STATUSES)[number];

export const BASKET_TYPES = ["subsistence", "respectability", "capabilityOutcome"] as const;
export type BasketType = (typeof BASKET_TYPES)[number];

export const FINAL_RATINGS = ["PASS", "PASS_WITH_LIMITATIONS", "FAIL", "INCOMPLETE"] as const;
export type FinalRating = (typeof FINAL_RATINGS)[number];

export const FEASIBILITY_FLAGS = ["true", "partial", "false"] as const;
export type FeasibilityFlag = (typeof FEASIBILITY_FLAGS)[number];

export const PHASE16_COUNTRIES = ["CHN", "USA", "JPN", "IND"] as const;
export type Phase16Country = (typeof PHASE16_COUNTRIES)[number];

/**
 * §三/§十一 Source category. The 12th distinct source (OECD_HISTORICAL_STATISTICS)
 * spans macro + wages for USA/JPN only and is its own explicit category so the
 * count reconciles to 12 (3 + 3 + 1 + 1 + 3 + 1) with no fake source.
 */
export const SOURCE_CATEGORIES = [
  "macroGdp",
  "wages",
  "basketPrices",
  "outcomes",
  "povertyWelfare",
  "macroWagesHistorical",
] as const;
export type SourceCategory = (typeof SOURCE_CATEGORIES)[number];

/**
 * §五 Five-level processing pipeline per source/anchor. Each level takes one of
 * the PROCESSING_STATUS values. Order: sourceDiscovered -> downloadCompleted ->
 * rawDataPreserved -> standardizationCompleted -> anchorReproductionCompleted.
 */
export const PROCESSING_STATUS = [
  "notInvestigated",
  "sourceIdentified",
  "accessVerified",
  "downloaded",
  "standardized",
  "reproduced",
  "blocked",
  "notApplicable",
] as const;
export type ProcessingStatus = (typeof PROCESSING_STATUS)[number];

/**
 * §七 Evidence level: WDI = modern observed official; Maddison/PWT-backcast =
 * historicalReconstruction. Silent merge / silent average are forbidden.
 */
export const EVIDENCE_LEVELS = ["modern", "historicalReconstruction"] as const;
export type EvidenceLevel = (typeof EVIDENCE_LEVELS)[number];

/**
 * §九 Comparability-by-data-type axes (7 macro/series types). Used for both
 * cross-country and within-country grading.
 */
export const COMPARABILITY_DATA_TYPES = [
  "macroGdp",
  "humanOutcome",
  "employeeWage",
  "historicalWage",
  "basketPrice",
  "welfareRatio",
  "laborDays",
] as const;
export type ComparabilityDataType = (typeof COMPARABILITY_DATA_TYPES)[number];

export interface SourceRegistryEntry {
  sourceId: string;
  publisher: string;
  datasetName: string;
  url: string;
  publicationVersion: string;
  countries: string[];
  startYear: number;
  endYear: number;
  frequency: string;
  variables: string[];
  unit: string;
  priceBasis: string;
  pppBasis: string;
  dataType: DataType;
  comparabilityStatus: ComparabilityStatus;
  license: string;
  programmaticAccess: boolean;
  downloadStatus: string;
  notes: string;
  /** §三/§十一 machine-readable category so the source count reconciles to 12. */
  category: SourceCategory;
  /** §七 WDI = modern; Maddison/PWT-backcast = historicalReconstruction. */
  evidenceLevel: EvidenceLevel;
  /** §五 five-level processing pipeline for this source. */
  processingStatus: {
    sourceDiscovered: ProcessingStatus;
    downloadCompleted: ProcessingStatus;
    rawDataPreserved: ProcessingStatus;
    standardizationCompleted: ProcessingStatus;
    anchorReproductionCompleted: ProcessingStatus;
  };
  /**
   * §八 Detailed wage representativeness. Only present on wage sources
   * (category ∈ {wages, macroWagesHistorical}). `isNationalRepresentative` MUST
   * be false when any city/employee/formal-only coverage applies.
   */
  representativeness?: WageRepresentativeness;
}

export interface WageRepresentativeness {
  populationCovered: string;
  employmentStatusCovered: string;
  urbanRuralCoverage: string;
  sexCoverage: string;
  occupationCoverage: string;
  skillCoverage: string;
  formalInformalCoverage: string;
  selfEmploymentCoverage: string;
  agriculturalCoverage: string;
  householdResourceCoverage: string;
  geographicCoverage: string;
  isNationalRepresentative: boolean;
}

export interface LivingBasketItem {
  itemName: string;
  quantity: number;
  unit: string;
  price?: number;
  currency?: string;
  priceYear?: number;
}

export interface NutritionConstraint {
  minKcalPerDay: number;
  minProteinGPerDay: number;
  minFatGPerDay?: number;
  notes?: string;
}

export interface LivingBasketRecord {
  basketId: string;
  basketType: BasketType;
  country: Phase16Country;
  period: string;
  householdSize: number;
  adultEquivalentMethod: string;
  items: LivingBasketItem[];
  nutritionConstraint: NutritionConstraint;
  housingTreatment: string;
  fuelTreatment: string;
  clothingTreatment: string;
  sourceId: string;
  dataType: DataType;
  comparabilityStatus: ComparabilityStatus;
  methodologyWarning?: string;
}

export interface FeasibilityMatrixEntry {
  source: string[];
  startYear: number;
  endYear: number;
  frequency: string;
  coverageQuality: string;
  representativeness: string;
  comparability: ComparabilityStatus;
  dataType: DataType;
  programmaticAccess: boolean;
  usableForAnnualSeries: boolean | "partial";
  usableForAnchorYears: boolean | "partial";
  usableForCrossCountryComparison: boolean | "partial" | "limited" | "conditional";
  mainLimitations: string;
}

/** §四 Real-WDI indicator coverage result (live fetch, not inferred). */
export interface IndicatorCountryCoverage {
  actualFirstValidYear: number | null;
  actualLastValidYear: number | null;
  recordCount: number;
  expectedCount: number;
  missingYears: number[];
  missingCount: number;
}
export interface IndicatorLevelEntry {
  indicatorCode: string;
  definition: string;
  priceBasis: string;
  countries: Record<Phase16Country, IndicatorCountryCoverage>;
}
export interface IndicatorLevelMacroFeasibility {
  verifiedAt: string;
  source: string;
  indicators: IndicatorLevelEntry[];
}

/** §六 Anchor window reproduction state. */
export interface AnchorFeasibilityWindow {
  reproductionCompleted: boolean;
  welfareRatioAvailable: boolean;
  laborDaysRequiredAvailable: boolean;
  crossCountryComparable: boolean;
  methodFeasibility: boolean;
}

/** §七 Evidence-level policy between WDI (modern) and Maddison (reconstruction). */
export interface EvidenceLevelPolicy {
  WDI: EvidenceLevel;
  Maddison: EvidenceLevel;
  silentMergeAllowed: boolean;
  silentAverageAllowed: boolean;
  overlapComparisonRequired: boolean;
}

/** §九 Comparability graded per data type. */
export type ComparabilityByDataType = Record<ComparabilityDataType, { grade: ComparabilityStatus; note: string }>;

/** §五 Per-source processing status snapshot used by the feasibility result. */
export interface SourceProcessStatus {
  sourceId: string;
  category: SourceCategory;
  pipeline: {
    sourceDiscovered: ProcessingStatus;
    downloadCompleted: ProcessingStatus;
    rawDataPreserved: ProcessingStatus;
    standardizationCompleted: ProcessingStatus;
    anchorReproductionCompleted: ProcessingStatus;
  };
}

export interface FeasibilityResult {
  phase: string;
  finalRating: FinalRating;
  sourceCommit: string;
  countries: Phase16Country[];
  targetPeriod: string;
  sourceCount: number;
  sourceRegistryCompleted: boolean;
  livingBasketSchemaCompleted: boolean;
  gdpHistoricalFeasibility: FeasibilityFlag;
  wageHistoricalFeasibility: FeasibilityFlag;
  basketPriceFeasibility: FeasibilityFlag;
  welfareRatioFeasibility: FeasibilityFlag;
  laborDaysRequiredFeasibility: FeasibilityFlag;
  anchorYearsFeasibility: Record<string, FeasibilityFlag>;
  crossCountryComparability: FeasibilityFlag;
  withinCountryComparability: FeasibilityFlag;
  historicalReconstructionRequired: boolean;
  recommendedNextStep: string;
  ndriFoundationPotential: "high" | "medium" | "low";
  formalFrontendIntegrationCompleted: boolean;
  formalCloseEligible: boolean;
  formalScoreEligible: boolean;
  formalRankingEligible: boolean;
  ndriEligible: boolean;
  feasibilityMatrix: Record<Phase16Country, Record<string, FeasibilityMatrixEntry>>;
  reportAnswers: Record<string, string>;

  // --- §三/§十一 Source-count reconciliation ---
  sourceCountReconciled: boolean;
  categoryCounts: Record<SourceCategory, number>;

  // --- §四 Indicator-level macro feasibility (real WDI) ---
  indicatorLevelMacroFeasibility: IndicatorLevelMacroFeasibility;

  // --- §五 Processing status ---
  sourceProcessStatuses: SourceProcessStatus[];

  // --- §六 Anchor window reproduction state ---
  anchorFeasibility: Record<string, AnchorFeasibilityWindow>;
  anchorYearsReproduced: Record<string, boolean>;

  // --- §七 Evidence-level policy ---
  evidenceLevelPolicy: EvidenceLevelPolicy;

  // --- §九 Comparability by data type ---
  crossCountryComparabilityByDataType: ComparabilityByDataType;
  withinCountryComparabilityByDataType: ComparabilityByDataType;

  // --- §十 Wage-basket pairing contract ---
  wageBasketPairingContractCompleted: boolean;

  // --- Reproduction completion flags (must stay false) ---
  welfareRatioReproductionCompleted: boolean;
  laborDaysReproductionCompleted: boolean;

  // --- §十二 Self-report: artifact did NOT auto-commit ---
  commitPerformed: boolean;
}
