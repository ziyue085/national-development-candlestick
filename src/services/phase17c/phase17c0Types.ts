/**
 * Phase 17C.0 — Resource–Price Pairing Concept & Pilot Route Preregistration.
 *
 * Concept layer ONLY. This module defines three resource paths, three price
 * concepts, the resource×price pairing-eligibility matrix, candidate pilot
 * routes, the required-data contract, and the hard status gates.
 *
 * This is NOT Phase 17C formal data Pilot. No living basket, no welfare ratio,
 * no labor days, no NDRI, no formal frontend integration, no scoring/ranking.
 *
 * Types here are read by the loader/validator (phase17c0Loader.ts) and by the
 * Phase 17C.0 tests. The canonical data lives in data/phase17c/*.json.
 */

export const PHASE17C0_PHASE = "phase17c0";

/** §四 three strictly separated resource paths. */
export const RESOURCE_PATH_IDS = [
  "ROUTE_A_EMPLOYEE_WAGE",
  "ROUTE_B_HOUSEHOLD_INCOME",
  "ROUTE_C_HOUSEHOLD_CONSUMPTION",
] as const;
export type ResourcePathId = (typeof RESOURCE_PATH_IDS)[number];

/** §五 three strictly separated price concepts. */
export const PRICE_CONCEPT_IDS = [
  "PRICE_TYPE_1_INFLATION_DEFLATOR",
  "PRICE_TYPE_2_OBSERVED_EXPENDITURE",
  "PRICE_TYPE_3_NORMATIVE_BASKET",
] as const;
export type PriceConceptId = (typeof PRICE_CONCEPT_IDS)[number];

/** §六 pairing eligibility — must distinguish four tiers. */
export const PAIRING_ELIGIBILITIES = [
  "DIRECTLY_ELIGIBLE",
  "CONDITIONALLY_ELIGIBLE",
  "DESCRIPTIVE_ONLY",
  "NOT_ELIGIBLE",
] as const;
export type PairingEligibility = (typeof PAIRING_ELIGIBILITIES)[number];

/** §十二 only A–F; welfare-ratio / labor-days / NDRI decisions are forbidden. */
export const DECISIONS = ["A", "B", "C", "D", "E", "F"] as const;
export type Decision = (typeof DECISIONS)[number];

export interface ResourcePathDef {
  id: ResourcePathId;
  label: string;
  resourceType: "wage" | "householdIncome" | "householdConsumption";
  preferredSourceId: string | null;
  unitOfAnalysis: "individual" | "household";
  populationCovered: string;
  exclusions: string[];
  centralTendency: "mean" | "median" | "aggregate";
  nominalOrReal: "nominal" | "real" | "either";
  taxTreatment: string;
  transferTreatment: string;
  /** Hard false: no resource path may be called "national ordinary-person total resource". */
  isNationalOrdinaryPersonResource: false;
  /** Each route measures a different thing; one may not silently stand in for another. */
  cannotSubstituteOtherRoute: true;
  /** Honest one-line description of what it actually measures. */
  labeledAs: string;
  /** Labels this route must NEVER receive. */
  notLabeledAs: string[];
  /** Route B only: the verified candidate's precise income subtype. */
  currentVerifiedCandidateSubtype?: string;
  /** Route B only: a desired future candidate that is NOT yet verified in this project. */
  futureDesiredCandidate?: { resourceSubtype: string; currentStatus: string };
}

/**
 * Locked, officially-sourced MEHOINUSA672N facts.
 * Census CPS ASEC "money income" is measured BEFORE personal income taxes and
 * EXCLUDES noncash benefits (SNAP, Medicaid, housing). It is NOT disposable
 * household income in the strict sense. These fields are asserted by tests.
 */
export interface MehoinVerifiedFacts {
  sourceId: string;
  fredId: string;
  real: true;
  median: true;
  unitOfAnalysis: "household";
  incomeConcept: "moneyIncome";
  taxStatus: "preTax";
  disposableIncomeVerified: false;
  postTaxIncome: false;
  noncashBenefitsIncluded: false;
  verifiedStartYear: number;
  notLabeledAs: string[];
}

/**
 * Locked, officially-sourced AHETPI facts.
 * Average Hourly Earnings of Production and Nonsupervisory Employees, Total
 * Private — NOMINAL mean, NOT real, NOT median, individual gross earnings.
 */
export interface AhetpiVerifiedFacts {
  sourceId: string;
  fredId: string;
  nominal: true;
  real: false;
  unit: "dollarsPerHour";
  frequency: "monthly";
  seasonalAdjustment: "seasonallyAdjusted";
  statistic: "mean";
  population: "productionAndNonsupervisoryEmployeesTotalPrivate";
  grossEarningsConcept: true;
  notLabeledAs: string[];
}

export interface PriceConceptDef {
  id: PriceConceptId;
  label: string;
  answersQuestion: string;
  cannotAnswerAlone: string;
  registeredSourceId: string | null;
  /** Whether the concept itself is defined (Type 3 normative basket is NOT yet). */
  conceptDefined: boolean;
  /** null = not assessed in this environment. */
  operationalAccessVerified: boolean | null;
  notToBeCalled: string[];
}

export interface MatrixEntry {
  resourcePathId: ResourcePathId;
  priceConceptId: PriceConceptId;
  pairingEligibility: PairingEligibility;
  formedIndicator: string;
  mainLimitations: string;
  /** True when a real resource must NOT be divided by a CPI index (double deflation). */
  forbidsDivisionByCpi?: boolean;
  /** True when individual wage vs household basket needs an explicit scenario flag. */
  requiresExplicitScenario?: boolean;
  /** True when the price concept is not yet registered (needs price-side audit). */
  pendingPriceSideAudit?: boolean;
  /** True when the pairing requires a normative basket that is not yet defined. */
  basketMustBeDefined?: boolean;
  /** True when the resource is pre-tax money income, NOT a disposable resource. */
  preTaxIncomeNotDisposableResource?: boolean;
  /** True when interpreting as disposable resource requires tax/transfer adjustment. */
  taxAndTransferAdjustmentRequiredForDisposableResourceInterpretation?: boolean;
}

export interface CandidateRoute {
  id: string;
  name: string;
  route: ResourcePathId;
  timeWindow: string;
  nature: string;
  pros: string[];
  limits: string[];
  allowedOutputs: string[];
  forbiddenOutputs: string[];
  status: "trendOnly" | "designOnly";
  recommendedForNextPhase: boolean;
}

export interface RequiredDataset {
  id: string;
  role: string;
  neededFor: string;
  status: "available" | "pendingPriceSideAudit" | "notDefined" | "gap";
  sourceId: string | null;
  note: string;
}

/** §十一 hard status gates. computationEligible flags are all false this phase. */
export interface Phase17c0State {
  phase17c0Completed: true;
  phase17cFormalPilotStarted: false;
  priceSideAuditCompleted: false;
  normativeLivingBasketDefined: false;
  resourcePricePairingConceptApproved: boolean;
  finalWageBasketPairingEligibility: false;
  welfareRatioEligible: false;
  laborDaysEligible: false;
  ndriEligible: false;
  formalFrontendIntegrationEligible: false;
  formalScoreEligible: false;
  rankingEligible: false;
}

export interface ConceptMatrixFile {
  meta: { phase: string; purpose: string; [k: string]: unknown };
  resourcePaths: ResourcePathDef[];
  priceConcepts: PriceConceptDef[];
  pairingMatrix: MatrixEntry[];
  /** Officially-sourced, test-locked MEHOIN facts (pre-tax money income, NOT disposable). */
  mehoinVerifiedFacts: MehoinVerifiedFacts;
  /** Officially-sourced, test-locked AHETPI facts (nominal mean, NOT real/median). */
  ahetpiVerifiedFacts: AhetpiVerifiedFacts;
  state: Phase17c0State;
}

export interface CandidateRoutesFile {
  meta: { phase: string; purpose: string; [k: string]: unknown };
  candidateRoutes: CandidateRoute[];
  decision: Decision;
  decisionRationale: string;
}

export interface RequiredDataContractFile {
  meta: { phase: string; purpose: string; [k: string]: unknown };
  requiredDatasets: RequiredDataset[];
  gaps: string[];
  knownLimitations: string[];
  stopConditions: string[];
  nextDecisionGate: string;
}
