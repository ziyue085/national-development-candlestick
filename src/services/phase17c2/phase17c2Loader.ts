/**
 * Phase 17C.2 loader + validator.
 * Reads the data/phase17c2 JSON deliverables and enforces the red lines from the
 * Phase 17C.2 prompt (§二十三):
 *   - basic communication belongs to Core Essential Cost
 *   - childcare only for households with children; single adult never deducts it
 *   - preschool vs school-age scenarios stay separate
 *   - national scenario is not a regional representative
 *   - MEHOIN is NOT verified disposable income
 *   - negative residual is preserved (not truncated to 0)
 *   - Residual Amount AND Residual Share are both required outputs
 *   - no "welfareRatio" field name anywhere
 *   - Core and Extended baskets must not be silently merged
 *   - different price base periods must not be directly subtracted
 *   - employer/government payments must not be double-counted into household spending
 *   - module is NOT a complete NDRI, no total score / ranking
 *   - scoring / ranking / frontend states remain false
 */
import { readFileSync } from "fs";
import { join } from "path";
import {
  ALLOWED_DECISIONS,
  type AllowedDecision,
  type CalculationContractFile,
  type DoubleCountingRulesFile,
  type EssentialCostBoundariesFile,
  type HouseholdScenariosFile,
  type IncomeConceptHierarchyFile,
  type NdriModulePositioningFile,
  type Phase17c2Result,
  type SourceFeasibilityRegistryFile,
  type ValidationResult,
} from "./phase17c2Types";

function path(name: string): string {
  return join(process.cwd(), "data", "phase17c2", name);
}

export function loadHouseholdScenarios(): HouseholdScenariosFile {
  return JSON.parse(readFileSync(path("phase17c2-household-scenarios.json"), "utf8")) as HouseholdScenariosFile;
}
export function loadIncomeConceptHierarchy(): IncomeConceptHierarchyFile {
  return JSON.parse(readFileSync(path("phase17c2-income-concept-hierarchy.json"), "utf8")) as IncomeConceptHierarchyFile;
}
export function loadEssentialCostBoundaries(): EssentialCostBoundariesFile {
  return JSON.parse(readFileSync(path("phase17c2-essential-cost-boundaries.json"), "utf8")) as EssentialCostBoundariesFile;
}
export function loadSourceFeasibilityRegistry(): SourceFeasibilityRegistryFile {
  return JSON.parse(readFileSync(path("phase17c2-source-feasibility-registry.json"), "utf8")) as SourceFeasibilityRegistryFile;
}
export function loadCalculationContract(): CalculationContractFile {
  return JSON.parse(readFileSync(path("phase17c2-calculation-contract.json"), "utf8")) as CalculationContractFile;
}
export function loadNdriModulePositioning(): NdriModulePositioningFile {
  return JSON.parse(readFileSync(path("phase17c2-ndri-module-positioning.json"), "utf8")) as NdriModulePositioningFile;
}
export function loadDoubleCountingRules(): DoubleCountingRulesFile {
  return JSON.parse(readFileSync(join(process.cwd(), "data", "phase17c2", "results", "phase17c2-double-counting-rules.json"), "utf8")) as DoubleCountingRulesFile;
}
export function loadResult(): Phase17c2Result {
  return JSON.parse(readFileSync(join(process.cwd(), "data", "phase17c2", "results", "phase17c2-result.json"), "utf8")) as Phase17c2Result;
}

// recursive key search (returns true if any object key matches)
function hasKey(obj: unknown, target: string): boolean {
  if (obj === null || typeof obj !== "object") return false;
  if (Array.isArray(obj)) return obj.some((v) => hasKey(v, target));
  for (const [k, v] of Object.entries(obj)) {
    if (k === target) return true;
    if (hasKey(v, target)) return true;
  }
  return false;
}

export function validatePhase17c2(): ValidationResult {
  const errors: string[] = [];
  const sc = loadHouseholdScenarios();
  const inc = loadIncomeConceptHierarchy();
  const ec = loadEssentialCostBoundaries();
  const reg = loadSourceFeasibilityRegistry();
  const cc = loadCalculationContract();
  const ndri = loadNdriModulePositioning();
  const dc = loadDoubleCountingRules();
  const res = loadResult();

  // ---- status required true ----
  const mustTrue = [
    "phase17c2FrameworkPreregistered",
    "householdScenariosDefined",
    "incomeConceptHierarchyDefined",
    "coreEssentialCostDefined",
    "extendedEssentialCostDefined",
    "calculationContractDefined",
    "sourceFeasibilityAuditCompleted",
    "doubleCountingRulesDefined",
    "ndriModulePositioningDefined",
  ] as const;
  for (const k of mustTrue) if (res.status[k] !== true) errors.push(`status.${k} must be true`);

  // ---- status required false ----
  const mustFalse = [
    "disposableResourceSeriesVerified",
    "essentialCostSeriesBuilt",
    "residualPurchasingPowerCalculated",
    "regionalVariationCaptured",
    "normativeLivingBasketDefined",
    "welfareRatioEligible",
    "laborDaysEligible",
    "ndriEligible",
    "formalFrontendIntegrationEligible",
    "formalScoreEligible",
    "rankingEligible",
  ] as const;
  for (const k of mustFalse) if (res.status[k] !== false) errors.push(`status.${k} must be false`);

  // ---- §六 post-commit status fields ----
  if (res.status.verifiedDisposableResourceSeriesAvailable !== false)
    errors.push("status.verifiedDisposableResourceSeriesAvailable must be false");
  if (res.status.priority1DirectSeriesVerified !== false)
    errors.push("status.priority1DirectSeriesVerified must be false");
  if (res.status.incomeSideRequiresTaxModelAndComparabilityAudit !== true)
    errors.push("status.incomeSideRequiresTaxModelAndComparabilityAudit must be true");

  // ---- decision ----
  if (!ALLOWED_DECISIONS.includes(res.decision as AllowedDecision)) errors.push("decision not in allowed set");
  for (const fd of ["WELFARE_RATIO", "LABOR_DAYS", "LIVING_BASKET", "NDRI_TOTAL", "RANKING", "SCORE", "FRONTEND", "COUNTRY_COMPARISON"]) {
    if (res.decision.toUpperCase().includes(fd)) errors.push(`decision must not encode forbidden outcome ${fd}`);
  }

  // ---- household scenarios ----
  const byId = new Map(sc.scenarios.map((s) => [s.scenarioId, s]));
  if (byId.get("A")!.childcareApplicable !== false) errors.push("Scenario A (single adult) must not deduct childcare");
  if (byId.get("B")!.childcareApplicable !== false) errors.push("Scenario B (no children) must not deduct childcare");
  if (byId.get("C")!.childcareApplicable !== true || byId.get("D")!.childcareApplicable !== true)
    errors.push("Scenarios C and D must have childcare applicable");
  if (byId.get("C")!.childAgeGroup === byId.get("D")!.childAgeGroup)
    errors.push("Scenario C (preschool) and D (school-age) must stay separate");
  for (const s of sc.scenarios) {
    if (s.geographicScope !== "nationalAverageScenario") errors.push(`Scenario ${s.scenarioId} must be nationalAverageScenario`);
    if (s.regionalRepresentative !== false) errors.push(`Scenario ${s.scenarioId} must not be regionalRepresentative`);
  }

  // ---- income hierarchy ----
  const p3 = inc.priorities.find((p) => p.level === 3);
  if (!p3 || p3.isVerifiedDisposable !== false) errors.push("Priority 3 (MEHOIN) must not be verified disposable income");
  if (inc.currentKnownData.disposable !== false) errors.push("currentKnownData.disposable must be false");
  if (!inc.fixedRulings.some((r) => /MEHOIN/i.test(r) && /not.*verified disposable/i.test(r)))
    errors.push("fixedRulings must state MEHOIN is not verified disposable income");
  if (inc.priority1VerifiedSourceCount !== 0)
    errors.push("incomeConceptHierarchy.priority1VerifiedSourceCount must be 0 (no verified direct post-tax median series registered)");

  // ---- §一-§四 post-commit source-semantics red lines ----
  const byIdSrc = new Map(reg.sources.map((s) => [s.sourceId, s]));
  const cbo = byIdSrc.get("CBO_HOUSEHOLD_INCOME");
  if (!cbo) errors.push("CBO_HOUSEHOLD_INCOME must be registered");
  else {
    if (cbo.medianHouseholdSeriesDirectlyAvailable !== false)
      errors.push("CBO must not be a directly-available median household series (medianHouseholdSeriesDirectlyAvailable=false)");
    if (cbo.directPriority1SeriesVerified !== false)
      errors.push("CBO direct Priority-1 series must not be verified (directPriority1SeriesVerified=false)");
    if (cbo.microsimulationOrDistributionalEstimate !== true)
      errors.push("CBO must be flagged as microsimulation/distributional estimate");
  }
  const cps = byIdSrc.get("CENSUS_CPS_ASEC");
  if (!cps) errors.push("CENSUS_CPS_ASEC must be registered");
  else {
    if (cps.observedSurveyMoneyIncome?.preTax !== true)
      errors.push("CPS observed survey money income must be pre-tax");
    if (cps.modeledPostTaxIncome?.directlyObserved !== false)
      errors.push("CPS modeled post-tax income must NOT be directly observed");
    if (cps.modeledPostTaxIncome?.modelDependent !== true)
      errors.push("CPS modeled post-tax income must be model-dependent");
    if (cps.longRunComparablePostTaxMedianSeriesVerified !== false)
      errors.push("CPS long-run comparable post-tax median series must NOT be verified");
  }
  const cex = byIdSrc.get("BLS_CEX");
  if (!cex) errors.push("BLS_CEX must be registered");
  else {
    if (cex.unitOfAnalysis !== "consumerUnit")
      errors.push("CEX unit of analysis must be consumerUnit");
    if (cex.statisticType !== "mean")
      errors.push("CEX statistic type must be mean");
    if (cex.normativeLivingBasket !== false)
      errors.push("CEX must not be a normative living basket");
    if (cex.medianTypicalHouseholdCost !== false)
      errors.push("CEX must not claim median typical-household cost");
  }
  const meps = byIdSrc.get("AHRQ_MEPS");
  if (!meps) errors.push("AHRQ_MEPS must be registered");
  else {
    if (meps.nationalHealthcareExpenditure !== false)
      errors.push("MEPS must not be a national healthcare expenditure aggregate");
    if (meps.householdOrPersonPaidMedicalCostCandidate !== true)
      errors.push("MEPS must be flagged as household/person-paid medical cost candidate");
  }

  // ---- essential cost boundaries ----
  const cats = ec.coreEssentialCost.categories;
  const comm = cats.find((c) => c.id === "communication");
  if (!comm || comm.inCore !== true) errors.push("Basic communication must be in Core Essential Cost");
  const childcare = cats.find((c) => c.id === "childcare");
  if (!childcare || childcare.scenarioDependent !== true) errors.push("Childcare must be scenarioDependent");
  if (ec.extendedEssentialCost.allowedInV1 !== false) errors.push("Extended essential cost must not be allowed in v1");
  if (!/not.*silently.*combin|not.*merge/i.test(ec.mergeRule)) errors.push("mergeRule must forbid silent core/extended merge");

  // ---- calculation contract ----
  if (cc.negativeHandling.preserveNegative !== true) errors.push("negative residual must be preserved");
  if (cc.negativeHandling.truncateToZero !== false) errors.push("negative residual must not be truncated to 0");
  if (!cc.outputs.includes("residualAmount") || !cc.outputs.includes("residualShare"))
    errors.push("both residualAmount and residualShare must be outputs");
  if (!cc.forbidden.some((f) => /base year|base period/i.test(f)))
    errors.push("calculation contract must forbid subtracting different base years/periods");
  if (!/core essential cost only/i.test(cc.v1Constraint)) errors.push("v1 must use core essential cost only");

  // ---- no 'welfareRatio' field name in METRIC / OUTPUT definitions ----
  // Note: status.welfareRatioEligible is a required gate flag (§22) and is intentionally
  // excluded here; the §23 prohibition targets computed metric/contract field names.
  for (const obj of [cc, ec, ndri, sc, inc, reg, dc]) {
    if (hasKey(obj, "welfareRatio")) errors.push("'welfareRatio' field name must not appear in metric/output definitions");
  }

  // ---- NDRI positioning ----
  if (ndri.isFullNdri !== false) errors.push("module must not be flagged as full NDRI");
  if (!ndri.forbiddenOutputs.includes("ndriTotalScore") || !ndri.forbiddenOutputs.includes("countryRanking"))
    errors.push("NDRI positioning must forbid total score and country ranking");
  if (ndri.supports.some((s) => /C[:：]/.test(s))) errors.push("NDRI module must not support C (conversion efficiency)");

  // ---- double counting ----
  if (dc.doubleCountingRisks.length === 0) errors.push("double-counting risks must be defined");
  if (!dc.doubleCountingRisks.some((r) => /employer/i.test(r.risk) || /government/i.test(r.risk)))
    errors.push("double-counting rules must cover employer/government payment duplication");

  // ---- country ----
  if (res.country !== "USA") errors.push("country must be USA");

  return { ok: errors.length === 0, errors };
}
