/**
 * Phase 17C.3 loader + validator.
 * Reads data/phase17c3/*.json and enforces the red lines from the
 * Phase 17C.3 audit brief:
 *   - observedSurveyMoneyIncome vs modeledAfterTaxIncome must stay distinct
 *   - MEHOIN is NOT after-tax / NOT disposable
 *   - CBO is NOT a directly-available median household series (averages within groups)
 *   - BEA aggregate personal income is NOT a household median resource
 *   - unverified fields must never be auto-set to true
 *   - same-upstream derivatives must not be counted as independent cross-source validation
 *   - formalResidualPurchasingPowerEligible must be false
 *   - verifiedDisposableResourceSeriesAvailable must be false
 *   - decision enum is controlled (A/B/C only)
 *   - fullSeriesDownloaded must be false (no full download this phase)
 */
import { readFileSync } from "fs";
import { join } from "path";
import {
  ALLOWED_DECISIONS,
  type AllowedDecision,
  type CostEndPlaceholderFile,
  type CrossYearComparabilityFile,
  type IncomeConceptRegistryFile,
  type Phase17c3Result,
  type RouteAssessmentFile,
  type SourceRegistryFile,
  type ValidationResult,
} from "./phase17c3Types";

function path(name: string): string {
  return join(process.cwd(), "data", "phase17c3", name);
}

export function loadSourceRegistry(): SourceRegistryFile {
  return JSON.parse(readFileSync(path("source-registry.json"), "utf8")) as SourceRegistryFile;
}
export function loadIncomeConceptRegistry(): IncomeConceptRegistryFile {
  return JSON.parse(readFileSync(path("income-concept-registry.json"), "utf8")) as IncomeConceptRegistryFile;
}
export function loadCrossYearComparability(): CrossYearComparabilityFile {
  return JSON.parse(readFileSync(path("cross-year-comparability.json"), "utf8")) as CrossYearComparabilityFile;
}
export function loadRouteAssessment(): RouteAssessmentFile {
  return JSON.parse(readFileSync(path("route-assessment.json"), "utf8")) as RouteAssessmentFile;
}
export function loadCostEndPlaceholder(): CostEndPlaceholderFile {
  return JSON.parse(readFileSync(path("cost-end-placeholder.json"), "utf8")) as CostEndPlaceholderFile;
}
export function loadResult(): Phase17c3Result {
  return JSON.parse(readFileSync(path("phase17c3-result.json"), "utf8")) as Phase17c3Result;
}

// income-concept entries keyed by sourceId+series
function entry(inc: IncomeConceptRegistryFile, sourceId: string, series: string) {
  return inc.entries.find((e) => e.sourceId === sourceId && e.seriesOrVariable === series);
}

export function validatePhase17c3(): ValidationResult {
  const errors: string[] = [];
  const src = loadSourceRegistry();
  const inc = loadIncomeConceptRegistry();
  const comp = loadCrossYearComparability();
  const routes = loadRouteAssessment();
  const cost = loadCostEndPlaceholder();
  const res = loadResult();

  // ---- decision enum ----
  if (!ALLOWED_DECISIONS.includes(res.decision as AllowedDecision))
    errors.push("decision not in allowed set (A/B/C only)");
  if (!/^A\.|^B\.|^C\./.test(res.decision)) errors.push("decision must start with A./B./C.");

  // ---- §七(1) observed vs modeled boundary (CPS) ----
  const cpsMoney = entry(inc, "CENSUS_CPS_ASEC", "MONEY_INCOME");
  const cpsAfter = entry(inc, "CENSUS_CPS_ASEC", "AFTER_TAX_INCOME");
  if (!cpsMoney) errors.push("CPS ASEC MONEY_INCOME concept missing");
  else {
    if (cpsMoney.directlyReported !== true) errors.push("CPS money income must be directly reported");
    if (cpsMoney.modeled !== false) errors.push("CPS money income must not be modeled");
    if (cpsMoney.preTax !== true) errors.push("CPS money income must be pre-tax");
  }
  if (!cpsAfter) errors.push("CPS ASEC AFTER_TAX_INCOME concept missing");
  else {
    if (cpsAfter.directlyReported !== false) errors.push("CPS after-tax income must NOT be directly reported");
    if (cpsAfter.modeled !== true) errors.push("CPS after-tax income must be model-dependent");
    if (cpsAfter.imputed !== true) errors.push("CPS after-tax income must be imputed");
    if (cpsAfter.preTax !== false) errors.push("CPS after-tax income must not be pre-tax");
    if (cpsAfter.afterTax !== true) errors.push("CPS after-tax income must be after-tax");
  }

  // ---- §七(2) MEHOIN not after-tax / not disposable ----
  const mehoin = entry(inc, "FRED_MEHOIN", "MEHOINUSA672N");
  if (!mehoin) errors.push("MEHOIN concept missing");
  else {
    if (mehoin.afterTax !== false) errors.push("MEHOIN must not be after-tax");
    if (mehoin.disposable !== false) errors.push("MEHOIN must not be disposable");
    if (mehoin.isVerifiedDisposable !== false) errors.push("MEHOIN must not be verified disposable");
    if (mehoin.preTax !== true) errors.push("MEHOIN must be pre-tax");
  }

  // ---- §七(3) CBO not a direct median series ----
  const cbo = entry(inc, "CBO_HOUSEHOLD_INCOME", "AFTER_TRANSFERS_AND_TAXES");
  if (!cbo) errors.push("CBO income concept missing");
  else {
    if (cbo.medianDirectlyAvailable !== false)
      errors.push("CBO must not be a directly-available median household series");
    if (cbo.medianConstructible !== false)
      errors.push("CBO group averages must not be constructible as a national median");
    if (cbo.modeled !== true) errors.push("CBO must be flagged as modeled");
    if (!/averageWithinDistributionalGroups/.test(cbo.statisticType))
      errors.push("CBO statistic type must be averageWithinDistributionalGroups");
    if (cbo.stateTaxesIncluded === true)
      errors.push("CBO standard after-tax measure must not subtract state/local taxes");
  }

  // ---- §七(4) BEA aggregate not a household median resource ----
  const bea = entry(inc, "BEA_PERSONAL_INCOME", "PERSONAL_INCOME");
  if (!bea) errors.push("BEA income concept missing");
  else {
    if (bea.unitOfAnalysis === "household") errors.push("BEA must not be household-level");
    if (bea.medianConstructible !== false) errors.push("BEA aggregate must not be median-constructible");
    if (bea.medianDirectlyAvailable !== false) errors.push("BEA aggregate must not be a median");
  }

  // ---- §七(5) unverified fields must not be auto-true ----
  if (res.status.verifiedDisposableResourceSeriesAvailable !== false)
    errors.push("status.verifiedDisposableResourceSeriesAvailable must be false");
  if (res.status.formalResidualPurchasingPowerEligible !== false)
    errors.push("status.formalResidualPurchasingPowerEligible must be false");
  if (res.status.priority1DirectSeriesVerified !== false)
    errors.push("status.priority1DirectSeriesVerified must be false");
  if (res.verifiedDisposableResourceSeriesAvailable !== false)
    errors.push("result.verifiedDisposableResourceSeriesAvailable must be false");
  if (res.formalResidualPurchasingPowerEligible !== false)
    errors.push("result.formalResidualPurchasingPowerEligible must be false");
  if (res.priority1DirectSeriesVerified !== false)
    errors.push("result.priority1DirectSeriesVerified must be false");

  // ---- §七(6) redefined independence counting (pre-commit semantic revision) ----
  if (src.sourceCount !== 8) errors.push("sourceCount must be 8");
  if (src.institutionallyDistinctSourceCount !== 6)
    errors.push("institutionallyDistinctSourceCount must be 6");
  if (src.rawDataIndependentSourceCount !== 2)
    errors.push("rawDataIndependentSourceCount must be 2 (Census primary survey + BEA NIPA)");
  if (src.independentValidationSourceCount !== 0)
    errors.push("independentValidationSourceCount must be 0 (no source independently validates CPS ASEC after-tax path)");
  if (!src.sourceIndependenceMethod || !/upstream/i.test(src.sourceIndependenceMethod))
    errors.push("sourceIndependenceMethod must explain upstream-based counting");
  if (src.independentSourceCountDeprecated === false)
    errors.push("independentSourceCount if present must be deprecated (true)");
  // no source may keep independentSource=true (binary field removed)
  for (const s of src.entries) {
    if (s.independentSource === true) errors.push(`source ${s.sourceId} must not keep independentSource=true`);
  }
  const cboSrc = src.entries.find((s) => s.sourceId === "CBO_HOUSEHOLD_INCOME");
  if (!cboSrc) errors.push("CBO source missing from registry");
  else if (!cboSrc.sharedUpstreamOrigin || cboSrc.sharedUpstreamOrigin === "none" || cboSrc.sharedUpstreamOrigin === "n/a")
    errors.push("CBO sharedUpstreamOrigin must be recorded (probable: shares CPS ASEC upstream)");
  if (res.sharedUpstreamOriginRisks.length === 0)
    errors.push("sharedUpstreamOriginRisks must be recorded");
  // result-level redefined counts must match the registry
  if (res.institutionallyDistinctSourceCount !== 6)
    errors.push("result.institutionallyDistinctSourceCount must be 6");
  if (res.rawDataIndependentSourceCount !== 2)
    errors.push("result.rawDataIndependentSourceCount must be 2");
  if (res.independentValidationSourceCount !== 0)
    errors.push("result.independentValidationSourceCount must be 0");
  if (!res.sourceIndependenceMethod || !/upstream/i.test(res.sourceIndependenceMethod))
    errors.push("result.sourceIndependenceMethod must explain upstream-based counting");

  // ---- §七(7)(8) hard false gates ----
  if (res.formalResidualPurchasingPowerEligible !== false)
    errors.push("formalResidualPurchasingPowerEligible must be false");
  if (res.verifiedDisposableResourceSeriesAvailable !== false)
    errors.push("verifiedDisposableResourceSeriesAvailable must be false");

  // ---- §七(10) full series not downloaded ----
  if (res.fullSeriesDownloaded !== false) errors.push("result.fullSeriesDownloaded must be false");
  if (src.fullSeriesDownloaded !== false) errors.push("sourceRegistry.fullSeriesDownloaded must be false");

  // ---- cross-year comparability: CPS must flag instability ----
  const cpsComp = comp.entries.find((e) => e.sourceId === "CENSUS_CPS_ASEC");
  if (!cpsComp) errors.push("CPS ASEC cross-year entry missing");
  else {
    if (cpsComp.variableNameStable !== false) errors.push("CPS variableNameStable must be false (raw vintages change)");
    if (cpsComp.definitionStable !== false) errors.push("CPS definitionStable must be false");
    if (cpsComp.modelStable !== false) errors.push("CPS modelStable must be false (tax model updated annually)");
    if (cpsComp.breakYears.length === 0) errors.push("CPS breakYears must be recorded");
  }

  // ---- route assessment: exactly the three controlled routes, A chosen ----
  const routeIds = routes.routes.map((r) => r.routeId);
  for (const rid of [
    "A. READY_FOR_MICRODATA_CONSTRUCTION_PILOT",
    "B. READY_FOR_MODELED_REFERENCE_HOUSEHOLD_RESOURCE_PILOT",
    "C. AFTER_TAX_HOUSEHOLD_RESOURCE_PATH_NOT_YET_VIABLE",
  ]) {
    if (!routeIds.includes(rid)) errors.push(`route ${rid} must be assessed`);
  }
  if (res.primaryRoute !== "A. READY_FOR_MICRODATA_CONSTRUCTION_PILOT")
    errors.push("primaryRoute must be A (microdata construction Pilot)");

  // ---- §七(rev) pre-commit method-boundary revision gates ----
  // Fix 1: weighted-median technically constructible BUT household unit NOT verified
  if (!cpsAfter) errors.push("CPS ASEC AFTER_TAX_INCOME concept missing (rev check)");
  else {
    if (cpsAfter.weightedMedianTechnicallyConstructible !== true)
      errors.push("CPS after-tax weightedMedianTechnicallyConstructible must be true (weight exists)");
    if (cpsAfter.householdLevelAggregationRuleVerified !== false)
      errors.push("CPS after-tax householdLevelAggregationRuleVerified must be false");
    if (cpsAfter.formalWeightedMedianSeriesVerified !== false)
      errors.push("CPS after-tax formalWeightedMedianSeriesVerified must be false");
    const money = entry(inc, "CENSUS_CPS_ASEC", "MONEY_INCOME");
    if (money && money.householdLevelAggregationRuleVerified !== false)
      errors.push("CPS money householdLevelAggregationRuleVerified must be false");
    if (money && money.formalWeightedMedianSeriesVerified !== false)
      errors.push("CPS money formalWeightedMedianSeriesVerified must be false");
  }
  if (res.status.weightedMedianTechnicallyConstructible !== true)
    errors.push("status.weightedMedianTechnicallyConstructible must be true");
  if (res.status.householdLevelAggregationRuleVerified !== false)
    errors.push("status.householdLevelAggregationRuleVerified must be false");
  if (res.status.formalWeightedMedianSeriesVerified !== false)
    errors.push("status.formalWeightedMedianSeriesVerified must be false");
  if (res.status.recordUnitVerified !== "partiallyVerified")
    errors.push("status.recordUnitVerified must be 'partiallyVerified'");
  if (res.status.taxUnitToHouseholdAggregationVerified !== false)
    errors.push("status.taxUnitToHouseholdAggregationVerified must be false");
  if (res.status.householdDeduplicationRuleVerified !== false)
    errors.push("status.householdDeduplicationRuleVerified must be false");
  if (res.status.weightApplicationRuleVerified !== "partiallyVerified")
    errors.push("status.weightApplicationRuleVerified must be 'partiallyVerified'");
  if (res.status.targetPopulationDefinitionVerified !== false)
    errors.push("status.targetPopulationDefinitionVerified must be false");

  // Fix 2: 2004 verified tax-model break; 2013/2020 downgraded to candidates
  if (!cpsComp) errors.push("CPS ASEC cross-year entry missing (rev check)");
  else {
    if (!Array.isArray(cpsComp.verifiedTaxModelBreakYears) || !cpsComp.verifiedTaxModelBreakYears.includes(2004))
      errors.push("CPS verifiedTaxModelBreakYears must include 2004");
    if (!cpsComp.verifiedBreaks || !cpsComp.verifiedBreaks.some((b) => b.year === 2004 && b.verified === true))
      errors.push("CPS verifiedBreaks must contain a verified 2004 taxModelBreak");
    const cand = Array.isArray(cpsComp.candidateComparabilityReviewYears) ? cpsComp.candidateComparabilityReviewYears : [];
    const y2013 = cand.find((c) => c.year === 2013);
    const y2020 = cand.find((c) => c.year === 2020);
    if (!y2013 || y2013.status !== "unknownPendingAudit")
      errors.push("2013 must be candidate (unknownPendingAudit), not a confirmed break");
    if (!y2020 || y2020.status !== "candidateComparabilityReview")
      errors.push("2020 must be candidate (candidateComparabilityReview), not a confirmed break");
  }

  // Fix 3: CBO institutionally independent but NOT independent raw-data / microdata validation
  if (!cboSrc) errors.push("CBO source missing (rev check)");
  else {
    if (cboSrc.institutionallyIndependent !== true)
      errors.push("CBO institutionallyIndependent must be true");
    if (cboSrc.rawDataIndependent !== false)
      errors.push("CBO rawDataIndependent must be false (shares CPS ASEC upstream)");
    if (cboSrc.independentRawDataValidation !== false)
      errors.push("CBO independentRawDataValidation must be false");
    if (cboSrc.independentMicrodataValidation !== false)
      errors.push("CBO independentMicrodataValidation must be false");
    if (cboSrc.methodologicallyIndependent !== "partial")
      errors.push("CBO methodologicallyIndependent must be 'partial'");
  }

  // Fix 4: Census official = primary evidence; IPUMS = secondary convenience mapping
  const censusSrc = src.entries.find((s) => s.sourceId === "CENSUS_CPS_ASEC");
  if (!censusSrc) errors.push("CENSUS_CPS_ASEC source missing (rev check)");
  else {
    if (censusSrc.authorityRole !== "primary")
      errors.push("CENSUS_CPS_ASEC authorityRole must be 'primary'");
    if (censusSrc.primaryEvidenceSource !== true)
      errors.push("CENSUS_CPS_ASEC primaryEvidenceSource must be true");
    if (!censusSrc.ipumsConvenienceMapping) errors.push("CENSUS_CPS_ASEC must declare ipumsConvenienceMapping");
    else {
      if (censusSrc.ipumsConvenienceMapping.authorityRole !== "secondaryConvenienceMapping")
        errors.push("IPUMS authorityRole must be 'secondaryConvenienceMapping'");
      if (censusSrc.ipumsConvenienceMapping.officialSource !== false)
        errors.push("IPUMS officialSource must be false");
      if (censusSrc.ipumsConvenienceMapping.primaryEvidenceSource !== false)
        errors.push("IPUMS primaryEvidenceSource must be false");
      if (censusSrc.ipumsConvenienceMapping.ipumsMappingVerified !== false)
        errors.push("IPUMS ipumsMappingVerified must be false (not yet pinned)");
    }
  }
  if (res.status.censusOfficialPrimaryEvidenceConfirmed !== true)
    errors.push("status.censusOfficialPrimaryEvidenceConfirmed must be true");
  if (res.status.ipumsConvenienceMappingConfirmed !== true)
    errors.push("status.ipumsConvenienceMappingConfirmed must be true");

  // Route A limitations (small-scale controlled pilot, no formal long-run series)
  const routeA = routes.routes.find((r) => r.routeId === "A. READY_FOR_MICRODATA_CONSTRUCTION_PILOT");
  if (!routeA) errors.push("Route A missing (rev check)");
  else {
    if (routeA.pilotScope !== "smallScaleControlledPilot")
      errors.push("Route A pilotScope must be 'smallScaleControlledPilot'");
    if (routeA.formalLongRunSeriesEligible !== false)
      errors.push("Route A formalLongRunSeriesEligible must be false");
    if (routeA.fullHistoricalConstructionEligible !== false)
      errors.push("Route A fullHistoricalConstructionEligible must be false");
  }
  if (res.pilotScope !== "smallScaleControlledPilot")
    errors.push("result.pilotScope must be 'smallScaleControlledPilot'");
  if (res.formalLongRunSeriesEligible !== false)
    errors.push("result.formalLongRunSeriesEligible must be false");
  if (res.fullHistoricalConstructionEligible !== false)
    errors.push("result.fullHistoricalConstructionEligible must be false");

  // ---- cost-end placeholder flags ----
  if (cost.metadataOnly !== true) errors.push("cost-end placeholder metadataOnly must be true");
  if (cost.seriesBuilt !== false) errors.push("cost-end placeholder seriesBuilt must be false");
  if (cost.formalCostPilotStarted !== false) errors.push("cost-end placeholder formalCostPilotStarted must be false");
  if (cost.categories.length !== 7) errors.push("cost-end placeholder must list all 7 core essential-cost categories");

  // ---- scope: no forbidden construction this phase ----
  if (res.status.residualPurchasingPowerCalculated !== false)
    errors.push("residualPurchasingPowerCalculated must be false (not computed this phase)");
  if (res.status.costSeriesFormalBuilt !== false)
    errors.push("costSeriesFormalBuilt must be false (no cost pilot this phase)");
  if (res.status.ndriEligible !== false) errors.push("ndriEligible must be false");
  if (res.status.formalScoreEligible !== false) errors.push("formalScoreEligible must be false");
  if (res.status.rankingEligible !== false) errors.push("rankingEligible must be false");

  // ---- commit guard ----
  if (res.commitPerformed !== false) errors.push("commitPerformed must be false (stop before commit)");
  if (res.CLOSED !== false) errors.push("CLOSED must be false (upstream decides closure)");

  // ---- double counting ----
  if (res.status.doubleCountingAuditRequired !== true)
    errors.push("doubleCountingAuditRequired must be true");

  return { ok: errors.length === 0, errors };
}
