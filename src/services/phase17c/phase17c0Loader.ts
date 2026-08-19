/**
 * Phase 17C.0 loader + validator.
 * Reads the three data/phase17c JSON deliverables and enforces structure,
 * enum membership, and the honesty rules from the Phase 17C.0 prompt:
 *   - wage must not impersonate household income
 *   - consumption must not become a basket price
 *   - real income must not be double-deflated by CPI
 *   - individual wage must not silently match a household basket
 *   - mean must not be silently marked median
 *   - CPI must not be marked an absolute living-cost level
 *   - WDI consumption must not enter a welfare-ratio denominator
 *   - all computation-eligible gates stay false
 */
import { readFileSync } from "fs";
import { join } from "path";
import {
  DECISIONS,
  PAIRING_ELIGIBILITIES,
  PRICE_CONCEPT_IDS,
  RESOURCE_PATH_IDS,
  type CandidateRoutesFile,
  type ConceptMatrixFile,
  type Decision,
  type Phase17c0State,
  type RequiredDataContractFile,
  type ResourcePathId,
} from "./phase17c0Types";

function path(name: string): string {
  return join(process.cwd(), "data/phase17c", name);
}

export function loadConceptMatrix(): ConceptMatrixFile {
  return JSON.parse(readFileSync(path("phase17c0-concept-matrix.json"), "utf8")) as ConceptMatrixFile;
}
export function loadCandidateRoutes(): CandidateRoutesFile {
  return JSON.parse(readFileSync(path("phase17c0-candidate-routes.json"), "utf8")) as CandidateRoutesFile;
}
export function loadRequiredDataContract(): RequiredDataContractFile {
  return JSON.parse(readFileSync(path("phase17c0-required-data-contract.json"), "utf8")) as RequiredDataContractFile;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

export function validatePhase17c0(): ValidationResult {
  const errors: string[] = [];
  let cm: ConceptMatrixFile;
  let cr: CandidateRoutesFile;
  let dc: RequiredDataContractFile;
  try {
    cm = loadConceptMatrix();
    cr = loadCandidateRoutes();
    dc = loadRequiredDataContract();
  } catch (e) {
    return { ok: false, errors: [`cannot read Phase 17C.0 JSON: ${(e as Error).message}`] };
  }

  // ---- resource paths ----
  if (!Array.isArray(cm.resourcePaths) || cm.resourcePaths.length !== 3) {
    errors.push(`resourcePaths must have exactly 3 entries, got ${Array.isArray(cm.resourcePaths) ? cm.resourcePaths.length : "non-array"}`);
  } else {
    const ids = cm.resourcePaths.map((r) => r.id).sort();
    const expected = [...RESOURCE_PATH_IDS].sort();
    if (JSON.stringify(ids) !== JSON.stringify(expected)) {
      errors.push(`resourcePaths ids must be ${expected.join(",")}, got ${ids.join(",")}`);
    }
    for (const r of cm.resourcePaths) {
      if (r.isNationalOrdinaryPersonResource !== false) errors.push(`${r.id}: isNationalOrdinaryPersonResource must be false`);
      if (r.cannotSubstituteOtherRoute !== true) errors.push(`${r.id}: cannotSubstituteOtherRoute must be true`);
      if (!Array.isArray(r.notLabeledAs) || r.notLabeledAs.length === 0) errors.push(`${r.id}: notLabeledAs must be non-empty`);
    }

    const routeA = cm.resourcePaths.find((r) => r.id === "ROUTE_A_EMPLOYEE_WAGE")!;
    if (routeA.unitOfAnalysis !== "individual") errors.push("ROUTE_A_EMPLOYEE_WAGE.unitOfAnalysis must be individual");
    if (!routeA.notLabeledAs.includes("家庭可支配收入")) errors.push("ROUTE_A must forbid label 家庭可支配收入");
    if (!routeA.notLabeledAs.includes("中位劳动者收入")) errors.push("ROUTE_A must forbid label 中位劳动者收入");
    if (routeA.centralTendency !== "mean") errors.push("ROUTE_A centralTendency must be mean (never silently median)");

    const routeB = cm.resourcePaths.find((r) => r.id === "ROUTE_B_HOUSEHOLD_INCOME")!;
    if (routeB.unitOfAnalysis !== "household") errors.push("ROUTE_B_HOUSEHOLD_INCOME.unitOfAnalysis must be household");
    if (routeB.centralTendency !== "median") errors.push("ROUTE_B centralTendency must be median (never silently mean)");
    if (routeB.nominalOrReal !== "real") errors.push("ROUTE_B nominalOrReal must be real");
    if (/disposable/i.test(routeB.label)) errors.push("ROUTE_B label must NOT claim 'disposable' (money income is pre-tax, not disposable)");
    if (/post-tax|post-Tax|税后|转移后/.test(routeB.taxTreatment)) errors.push("ROUTE_B taxTreatment must NOT be post-tax (Census money income is pre-tax)");
    if (/post.tax post.transfer|税后转移后/.test(routeB.labeledAs)) errors.push("ROUTE_B labeledAs must NOT claim post-tax post-transfer");

    const routeC = cm.resourcePaths.find((r) => r.id === "ROUTE_C_HOUSEHOLD_CONSUMPTION")!;
    if (!routeC.notLabeledAs.includes("生活篮子价格")) errors.push("ROUTE_C must forbid label 生活篮子价格");
    if (routeC.nominalOrReal !== "real") errors.push("ROUTE_C nominalOrReal must be real");
  }

  // ---- price concepts ----
  if (!Array.isArray(cm.priceConcepts) || cm.priceConcepts.length !== 3) {
    errors.push(`priceConcepts must have exactly 3 entries, got ${Array.isArray(cm.priceConcepts) ? cm.priceConcepts.length : "non-array"}`);
  } else {
    const ids = cm.priceConcepts.map((p) => p.id).sort();
    const expected = [...PRICE_CONCEPT_IDS].sort();
    if (JSON.stringify(ids) !== JSON.stringify(expected)) {
      errors.push(`priceConcepts ids must be ${expected.join(",")}, got ${ids.join(",")}`);
    }
    const p1 = cm.priceConcepts.find((p) => p.id === "PRICE_TYPE_1_INFLATION_DEFLATOR")!;
    if (!p1.notToBeCalled.includes("绝对生活成本水平")) errors.push("PRICE_TYPE_1 must forbid label 绝对生活成本水平");
    if (!p1.conceptDefined) errors.push("PRICE_TYPE_1 must be conceptDefined=true");
    const p3 = cm.priceConcepts.find((p) => p.id === "PRICE_TYPE_3_NORMATIVE_BASKET")!;
    if (p3.conceptDefined !== false) errors.push("PRICE_TYPE_3 normative basket must be conceptDefined=false this phase");
    if (!p3.notToBeCalled.includes("CPI权重")) errors.push("PRICE_TYPE_3 must forbid label CPI权重");
  }

  // ---- pairing matrix ----
  if (!Array.isArray(cm.pairingMatrix) || cm.pairingMatrix.length < 6) {
    errors.push(`pairingMatrix must have >= 6 entries, got ${Array.isArray(cm.pairingMatrix) ? cm.pairingMatrix.length : "non-array"}`);
  } else {
    const validPaths = new Set(RESOURCE_PATH_IDS);
    const validPrices = new Set(PRICE_CONCEPT_IDS);
    for (const m of cm.pairingMatrix) {
      if (!validPaths.has(m.resourcePathId as ResourcePathId)) errors.push(`pairingMatrix bad resourcePathId ${m.resourcePathId}`);
      if (!validPrices.has(m.priceConceptId)) errors.push(`pairingMatrix bad priceConceptId ${m.priceConceptId}`);
      if (!PAIRING_ELIGIBILITIES.includes(m.pairingEligibility)) errors.push(`pairingMatrix bad eligibility ${m.pairingEligibility}`);
    }
    const b1 = cm.pairingMatrix.find((m) => m.resourcePathId === "ROUTE_B_HOUSEHOLD_INCOME" && m.priceConceptId === "PRICE_TYPE_1_INFLATION_DEFLATOR");
    if (!b1) errors.push("pairingMatrix missing ROUTE_B × PRICE_TYPE_1");
    else if (b1.forbidsDivisionByCpi !== true) errors.push("ROUTE_B × PRICE_TYPE_1 must forbidsDivisionByCpi=true (MEHOIN already real)");

    const a3 = cm.pairingMatrix.find((m) => m.resourcePathId === "ROUTE_A_EMPLOYEE_WAGE" && m.priceConceptId === "PRICE_TYPE_3_NORMATIVE_BASKET");
    if (!a3) errors.push("pairingMatrix missing ROUTE_A × PRICE_TYPE_3");
    else {
      if (a3.requiresExplicitScenario !== true) errors.push("ROUTE_A × PRICE_TYPE_3 must requiresExplicitScenario=true");
      if (a3.pairingEligibility === "DIRECTLY_ELIGIBLE") errors.push("ROUTE_A × PRICE_TYPE_3 must NOT be DIRECTLY_ELIGIBLE (individual wage vs household basket)");
    }
    const c3 = cm.pairingMatrix.find((m) => m.resourcePathId === "ROUTE_C_HOUSEHOLD_CONSUMPTION" && m.priceConceptId === "PRICE_TYPE_3_NORMATIVE_BASKET");
    if (!c3) errors.push("pairingMatrix missing ROUTE_C × PRICE_TYPE_3");
    else if (c3.pairingEligibility !== "NOT_ELIGIBLE") errors.push("ROUTE_C × PRICE_TYPE_3 must be NOT_ELIGIBLE (consumption ≠ basket price)");
  }

  // ---- state gates ----
  const s = cm.state as Phase17c0State;
  if (s.phase17c0Completed !== true) errors.push("state.phase17c0Completed must be true");
  if (s.phase17cFormalPilotStarted !== false) errors.push("state.phase17cFormalPilotStarted must be false");
  if (s.priceSideAuditCompleted !== false) errors.push("state.priceSideAuditCompleted must be false");
  if (s.normativeLivingBasketDefined !== false) errors.push("state.normativeLivingBasketDefined must be false");
  if (s.finalWageBasketPairingEligibility !== false) errors.push("state.finalWageBasketPairingEligibility must be false");
  if (s.welfareRatioEligible !== false) errors.push("state.welfareRatioEligible must be false");
  if (s.laborDaysEligible !== false) errors.push("state.laborDaysEligible must be false");
  if (s.ndriEligible !== false) errors.push("state.ndriEligible must be false");
  if (s.formalFrontendIntegrationEligible !== false) errors.push("state.formalFrontendIntegrationEligible must be false");
  if (s.formalScoreEligible !== false) errors.push("state.formalScoreEligible must be false");
  if (s.rankingEligible !== false) errors.push("state.rankingEligible must be false");
  if (typeof s.resourcePricePairingConceptApproved !== "boolean") errors.push("state.resourcePricePairingConceptApproved must be boolean (adjudicated, not preset)");

  // ---- MEHOIN verified facts (pre-tax money income, NOT disposable) ----
  const m = cm.mehoinVerifiedFacts;
  if (!m) {
    errors.push("mehoinVerifiedFacts is required");
  } else {
    if (m.sourceId !== "USA_CENSUS_CPS") errors.push("mehoinVerifiedFacts.sourceId must be USA_CENSUS_CPS");
    if (m.fredId !== "MEHOINUSA672N") errors.push("mehoinVerifiedFacts.fredId must be MEHOINUSA672N");
    if (m.real !== true) errors.push("mehoinVerifiedFacts.real must be true");
    if (m.median !== true) errors.push("mehoinVerifiedFacts.median must be true");
    if (m.unitOfAnalysis !== "household") errors.push("mehoinVerifiedFacts.unitOfAnalysis must be household");
    if (m.incomeConcept !== "moneyIncome") errors.push("mehoinVerifiedFacts.incomeConcept must be moneyIncome (NOT disposable)");
    if (m.taxStatus !== "preTax") errors.push("mehoinVerifiedFacts.taxStatus must be preTax");
    if (m.disposableIncomeVerified !== false) errors.push("mehoinVerifiedFacts.disposableIncomeVerified must be false");
    if (m.postTaxIncome !== false) errors.push("mehoinVerifiedFacts.postTaxIncome must be false");
    if (m.noncashBenefitsIncluded !== false) errors.push("mehoinVerifiedFacts.noncashBenefitsIncluded must be false");
    if (m.verifiedStartYear !== 1984) errors.push("mehoinVerifiedFacts.verifiedStartYear must be 1984");
    if (!Array.isArray(m.notLabeledAs) || m.notLabeledAs.length === 0) errors.push("mehoinVerifiedFacts.notLabeledAs must be non-empty");
    if (!m.notLabeledAs.includes("disposableHouseholdIncome")) errors.push("mehoinVerifiedFacts must forbid label disposableHouseholdIncome");
    if (!m.notLabeledAs.includes("postTaxPostTransfer")) errors.push("mehoinVerifiedFacts must forbid label postTaxPostTransfer");
  }

  // ---- AHETPI verified facts (nominal mean, NOT real/median) ----
  const a = cm.ahetpiVerifiedFacts;
  if (!a) {
    errors.push("ahetpiVerifiedFacts is required");
  } else {
    if (a.sourceId !== "USA_BLS_CES") errors.push("ahetpiVerifiedFacts.sourceId must be USA_BLS_CES");
    if (a.fredId !== "AHETPI") errors.push("ahetpiVerifiedFacts.fredId must be AHETPI");
    if (a.nominal !== true) errors.push("ahetpiVerifiedFacts.nominal must be true");
    if (a.real !== false) errors.push("ahetpiVerifiedFacts.real must be false");
    if (a.unit !== "dollarsPerHour") errors.push("ahetpiVerifiedFacts.unit must be dollarsPerHour");
    if (a.frequency !== "monthly") errors.push("ahetpiVerifiedFacts.frequency must be monthly");
    if (a.seasonalAdjustment !== "seasonallyAdjusted") errors.push("ahetpiVerifiedFacts.seasonalAdjustment must be seasonallyAdjusted");
    if (a.statistic !== "mean") errors.push("ahetpiVerifiedFacts.statistic must be mean (NOT median)");
    if (a.population !== "productionAndNonsupervisoryEmployeesTotalPrivate") errors.push("ahetpiVerifiedFacts.population must be productionAndNonsupervisoryEmployeesTotalPrivate");
    if (a.grossEarningsConcept !== true) errors.push("ahetpiVerifiedFacts.grossEarningsConcept must be true");
    if (!Array.isArray(a.notLabeledAs) || a.notLabeledAs.length === 0) errors.push("ahetpiVerifiedFacts.notLabeledAs must be non-empty");
    if (!a.notLabeledAs.includes("median")) errors.push("ahetpiVerifiedFacts must forbid label median");
  }

  // ---- candidate routes + decision ----
  if (!Array.isArray(cr.candidateRoutes) || cr.candidateRoutes.length !== 4) {
    errors.push(`candidateRoutes must have exactly 4 entries, got ${Array.isArray(cr.candidateRoutes) ? cr.candidateRoutes.length : "non-array"}`);
  }
  if (!DECISIONS.includes(cr.decision as Decision)) errors.push(`decision must be one of A-F, got ${cr.decision}`);
  if (cr.decision !== "D") errors.push(`decision must be D (READY_FOR_PARALLEL_RESOURCE_PATH_PILOT_DESIGN) for this phase, got ${cr.decision}`);

  // ---- required data contract ----
  if (!Array.isArray(dc.requiredDatasets)) {
    errors.push("requiredDatasets must be an array");
  } else {
    const byId = Object.fromEntries(dc.requiredDatasets.map((d) => [d.id, d]));
    if (byId.DS_WDI_CONSUMPTION?.status !== "available") errors.push("DS_WDI_CONSUMPTION must be available");
    if (byId.DS_NORMATIVE_BASKET?.status !== "notDefined") errors.push("DS_NORMATIVE_BASKET must be notDefined (out of scope)");
    if (byId.DS_PRICE_TYPE_2_EXPENDITURE?.status !== "pendingPriceSideAudit") errors.push("DS_PRICE_TYPE_2_EXPENDITURE must be pendingPriceSideAudit");
  }

  return { ok: errors.length === 0, errors };
}
