/**
 * Phase 17B — types and enums (research layer only).
 *
 * These mirror the JSON schemas under data/phase17b/schemas. They are NOT
 * imported by the formal frontend, scoring, OHLC, or K-line pipeline and must
 * never feed NDRI total-score computation.
 *
 * Source/representativeness audit only: no wage standardisation, no welfare
 * ratio, no labor-days, no NDRI, no formal frontend.
 */

/** §十三 processing pipeline — the HONEST max level reached. */
export const PROCESSING_STATUS = [
  "notInvestigated",
  "sourceIdentified",
  "accessVerified",
  "metadataVerified",
  "sampleDownloaded",
  "standardizationPrototyped",
  "fullSeriesDownloaded",
  "blocked",
  "notApplicable",
] as const;
export type ProcessingStatus = (typeof PROCESSING_STATUS)[number];

/** §二十一 comparability layering. */
export const COMPARABILITY_STATUSES = [
  "fullyComparable",
  "conditionallyComparable",
  "limitedComparability",
  "notDirectlyComparable",
  "notReady",
] as const;
export type ComparabilityStatus = (typeof COMPARABILITY_STATUSES)[number];

/** §十 three resource routes. */
export const RESOURCE_TYPES = ["wage", "householdIncome", "householdConsumption"] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];

/** §十一 source category. */
export const SOURCE_CATEGORIES = ["internationalOrg", "nationalOfficial", "historicalResearch"] as const;
export type SourceCategory = (typeof SOURCE_CATEGORIES)[number];

export const DATA_TYPES = [
  "observedOfficial",
  "officialBackcast",
  "historicalReconstruction",
  "proxyEstimate",
] as const;
export type DataType = (typeof DATA_TYPES)[number];

export const CENTRAL_TENDENCIES = ["mean", "median", "minimum", "percentile", "index"] as const;
export type CentralTendency = (typeof CENTRAL_TENDENCIES)[number];

export const NOMINAL_REAL = ["nominal", "real"] as const;
export type NominalOrReal = (typeof NOMINAL_REAL)[number];

/**
 * §七 resource-side pairing potential.
 * Phase 17B only identifies RESOURCE-SIDE candidates. A full wage-basket
 * pairing requires the price side to be audited (Phase 17C), so no source is
 * marked as a complete pairing candidate here.
 */
export const RESOURCE_SIDE_BASKET_POTENTIALS = [
  "resourceSideEligibleCandidate",
  "resourceSideConditionallyEligibleCandidate",
  "resourceSideIllustrativeOnly",
  "resourceSideNotSuitable",
  "resourceSideNotAssessed",
] as const;
export type ResourceSideBasketPotential = (typeof RESOURCE_SIDE_BASKET_POTENTIALS)[number];

/** Deprecated name kept for schema compatibility; prefer RESOURCE_SIDE_*. */
export const BASKET_POTENTIALS = RESOURCE_SIDE_BASKET_POTENTIALS;
export type BasketPotential = ResourceSideBasketPotential;

export const FEASIBILITY_FLAGS = ["true", "partial", "false"] as const;
export type FeasibilityFlag = (typeof FEASIBILITY_FLAGS)[number];

export const NATIONAL_REPRESENTATIVENESS = ["high", "medium", "low"] as const;
export type NationalRepresentativeness = (typeof NATIONAL_REPRESENTATIVENESS)[number];

export const PHASE17B_COUNTRIES = ["CHN", "USA", "JPN", "IND"] as const;
export type Phase17bCountry = (typeof PHASE17B_COUNTRIES)[number];

/** §十一 split access-status object (replaces the single `accessVerified` bool). */
export interface AccessStatus {
  accessMechanismIdentified: boolean;
  accessAttempted: boolean;
  httpResponseReceived: boolean;
  metadataRetrieved: boolean;
  sampleDownloaded: boolean;
  blockedByEnvironment: boolean;
  operationalAccessVerified: boolean;
}

/** §十四 representativeness — required on every wage/income/consumption source. */
export interface Representativeness {
  populationCovered: string;
  employmentStatusCovered: string;
  urbanRuralCoverage: string;
  sexCoverage: string;
  ageCoverage: string;
  occupationCoverage: string;
  skillCoverage: string;
  industryCoverage: string;
  formalInformalCoverage: string;
  selfEmploymentCoverage: string;
  agriculturalCoverage: string;
  unemploymentCoverage: string;
  householdResourceCoverage: string;
  geographicCoverage: string;
  incomeConcept: string;
  centralTendency: CentralTendency | string;
  timeUnit: string;
  priceAdjustment: string;
  taxTreatment: string;
  transferTreatment: string;
  isNationalRepresentative: boolean;
  /** Phase 17B historical erratum: MEHOIN is Census money income (pre-tax), NOT disposable. */
  disposableIncomeVerified?: boolean;
  postTaxIncome?: boolean;
  noncashBenefitsIncluded?: boolean;
}

/**
 * §四 wage-source-specific representativeness. Only populated for wage sources.
 * Captures the production/nonsupervisory-employee limitation of AHETPI etc.
 */
export interface WageRepresentativeness {
  populationCovered: "productionAndNonsupervisoryEmployees";
  sectorCoverage: "totalPrivate";
  managementCoverage: "excluded";
  selfEmploymentCoverage: "excluded";
  householdResourceCoverage: false;
  longRunEmployeeWageProxyFeasible: boolean;
  nationalWorkerResourceRepresentativeness: "limited" | NationalRepresentativeness;
  householdResourceRepresentativeness: false;
}

export interface SourceRegistryEntry {
  sourceId: string;
  publisher: string;
  datasetName: string;
  url: string;
  category: SourceCategory;
  countries: string[];
  theoreticalStartYear: number;
  verifiedStartYear: number | null;
  verifiedEndYear: number | null;
  variables: string[];
  frequency: string;
  unit: string;
  dataType: DataType;
  comparabilityStatus: ComparabilityStatus;
  license: string;
  programmaticAccess: boolean;
  registrationRequired: boolean;
  paymentRequired: boolean;
  resourceType: ResourceType;
  processingStatus: ProcessingStatus;
  /** @deprecated use `access` object */
  accessVerified?: boolean;
  access: AccessStatus;
  sampleDownloaded: boolean;
  fullSeriesDownloaded: boolean;
  resourceSidePairingPotential: ResourceSideBasketPotential;
  /** present only for wage sources (AHETPI etc.) */
  wageRepresentativeness?: WageRepresentativeness;
  /** present only for household-income sources (MEHOIN etc.) */
  householdIncomeRepresentativeness?: {
    resourceType: "householdIncome";
    centralTendency: "median";
    priceAdjustment: "real";
    householdConcept: "household";
    verifiedStartYear: number;
    cannotSubstituteWage: boolean;
    notDirectlyComparableWithOECDAvgWage: boolean;
  };
  representativeness: Representativeness;
  notes: string;
}

export interface SourceRegistryFile {
  meta: {
    registryId: string;
    phase: string;
    actualSourceCount: number;
    uniqueSourceIdCount: number;
    duplicateSourceIdCount: number;
    categoryCounts: Record<string, number>;
    externalRawCacheUsed: boolean;
    [k: string]: unknown;
  };
  sources: SourceRegistryEntry[];
}

/** §二十 matrix row. */
export interface MatrixRow {
  country: string;
  sourceId: string;
  datasetName: string;
  variableId: string;
  variableName: string;
  resourceType: ResourceType;
  actualStartYear: number | "unknown";
  actualEndYear: number | "unknown";
  frequency: string;
  sampleDownloaded: boolean;
  fullSeriesDownloaded: boolean;
  populationCovered: string;
  geographicCoverage: string;
  formalInformalCoverage: string;
  selfEmploymentCoverage: string;
  agriculturalCoverage: string;
  incomeConcept: string;
  centralTendency: string;
  nominalOrReal: NominalOrReal;
  unit: string;
  priceAdjustment: string;
  withinCountryTemporalComparability: ComparabilityStatus;
  crossCountryComparability: ComparabilityStatus;
  crossSourceComparability: ComparabilityStatus;
  futureResourceSidePairingPotential: ResourceSideBasketPotential;
  mainLimitations: string;
}

/** §十三 result JSON. */
export interface Phase17bAuditResult {
  phase: string;
  phaseName: string;
  sourceCommit: string;
  finalRating: "PASS" | "PASS_WITH_LIMITATIONS" | "FAIL" | "INCOMPLETE";
  countries: string[];
  targetPeriod: string;

  actualSourceCount: number;
  uniqueSourceIdCount: number;
  duplicateSourceIdCount: number;
  sourceCountByCategory: Record<string, number>;

  // §二 sample-count semantics (kept distinct + consistent)
  sampleFileCount: number;
  sampleDatasetCount: number;
  sampleSourceCount: number;
  sampleDownloadedRegistryEntryCount: number;
  samplePublisherCount: number;

  // §十一 access-status split
  accessMechanismIdentifiedCount: number;
  operationalAccessVerifiedCount: number;
  metadataVerifiedCount: number;
  sampleDownloadedCount: number;
  fullSeriesDownloadedCount: number;
  blockedCount: number;

  countrySourceVariableMatrix: MatrixRow[];

  // §十二 / §三 feasibility (renamed to data feasibility)
  wageDataFeasibilityByCountry: Record<string, FeasibilityFlag>;
  householdIncomeFeasibilityByCountry: Record<string, FeasibilityFlag>;
  householdConsumptionFeasibilityByCountry: Record<string, FeasibilityFlag>;

  representativenessByCountry: Record<string, NationalRepresentativeness>;
  withinCountryComparabilityByCountry: Record<string, Record<string, ComparabilityStatus>>;
  crossCountryComparabilityByResourceType: Record<ResourceType, ComparabilityStatus>;

  // §七 resource-side pairing (downgraded from full basket pairing)
  resourceSidePairingCandidateCount: number;
  materialOutcomeCandidateCount: number;
  resourceSidePairingPotentialByCountry: Record<string, ResourceSideBasketPotential>;
  priceSideAuditCompleted: false;
  finalWageBasketPairingEligibility: false;

  // §六 WDI consumption correct role
  wdiHouseholdConsumptionRole: "materialOutcomeOrConsumptionResource";
  wdiHouseholdConsumptionBasketPriceEligible: false;

  // §八 OECD JPN unit/scale resolution
  oecdJapanUnitResolutionStatus: {
    observedValue: number;
    labeledUnit: string;
    suspectedIssue: "unitOrScaleParsingError";
    unitResolved: false;
    excludedPendingUnitResolution: true;
    suspectedUnitOrScaleParsingError: true;
    notAnEconomicOutlierConclusion: true;
    action: string;
  };
  excludedPendingUnitResolution: true;

  // §九 repo path honesty
  externalRawCacheUsed: false;

  // §十 dedup report
  dedupReport: {
    sourcesLength: number;
    uniqueSourceIdCount: number;
    duplicateSourceIdCount: number;
    uniquePublisherDatasetCount: number;
    duplicateDatasetNameCount: number;
    maddisonSeparateFromPwt: boolean;
  };

  recommendedNextStep: string;
  ndriFoundationPotential: "high" | "medium" | "low";

  // §四 gates — all false
  welfareRatioCalculationEligible: false;
  laborDaysCalculationEligible: false;
  formalFrontendIntegrationCompleted: false;
  formalCloseEligible: false;
  formalScoreEligible: false;
  formalRankingEligible: false;
  ndriEligible: false;
  commitPerformed: false;

  requests: Array<{ sampleFile: string; sourceId: string; country: string; httpStatus: number; sha256: string; sampleOnly: boolean; fullSeriesDownloaded: boolean }>;
  downloads: string[];
  limitations: string[];
}

/** §八 OECD Japan unit-resolution status (typed helper). */
export interface OecdJapanUnitStatus {
  observedValue: number;
  labeledUnit: string;
  suspectedIssue: "unitOrScaleParsingError";
  unitResolved: false;
  excludedPendingUnitResolution: true;
  suspectedUnitOrScaleParsingError: true;
  notAnEconomicOutlierConclusion: true;
  action: string;
}
