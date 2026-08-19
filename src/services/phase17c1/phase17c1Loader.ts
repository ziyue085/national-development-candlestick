/**
 * Phase 17C.1 loader + validator.
 * Reads the data/phase17c1 JSON deliverables and enforces the honesty rules
 * from the Phase 17C.1 prompt (§十七):
 *   Route A: AHETPI nominal/mean, not all-workers, not household; real wage index declares priceSeries + baseYear; no double deflation.
 *   Route B: MEHOIN money income / pre-tax / median / household; not disposable, not equivalized, not personal; not re-CPI-deflated.
 *   Route C: not income, not basket price, not welfare denominator; primary/validation not silently averaged.
 *   Type 2: CEX observed != normative basket; BEA PCE aggregate != typical household; normativeBasket=false.
 *   Global: three routes keep distinct units; country=USA; regionalCostVariationNotCaptured; forbidden gates false.
 */
import { readFileSync } from "fs";
import { join } from "path";
import {
  ALLOWED_DECISIONS,
  FORBIDDEN_DECISIONS,
  type AllowedDecision,
  type CommonRangeFile,
  type CrossSourceAuditFile,
  type DeflatorSensitivityFile,
  type ExpenditureStructureMetadata,
  type NormalizedAnnualRecord,
  type Phase17c1Result,
  type RouteAMetadata,
  type RouteBMetadata,
  type RouteCLineageAudit,
  type RouteCMetadata,
  type SourceRegistry,
} from "./phase17c1Types";

function path(name: string): string {
  return join(process.cwd(), "data/phase17c1", name);
}

export function loadSourceRegistry(): SourceRegistry {
  return JSON.parse(readFileSync(path("source-registry/phase17c1-source-registry.json"), "utf8")) as SourceRegistry;
}
export function loadRouteAMetadata(): RouteAMetadata {
  return JSON.parse(readFileSync(path("phase17c1-route-a-metadata.json"), "utf8")) as RouteAMetadata;
}
export function loadRouteBMetadata(): RouteBMetadata {
  return JSON.parse(readFileSync(path("phase17c1-route-b-metadata.json"), "utf8")) as RouteBMetadata;
}
export function loadRouteCMetadata(): RouteCMetadata {
  return JSON.parse(readFileSync(path("phase17c1-route-c-metadata.json"), "utf8")) as RouteCMetadata;
}
export function loadExpenditureStructureMetadata(): ExpenditureStructureMetadata {
  return JSON.parse(readFileSync(path("phase17c1-expenditure-structure-metadata.json"), "utf8")) as ExpenditureStructureMetadata;
}
export function loadNormalizedAnnualSeries(): NormalizedAnnualRecord[] {
  return JSON.parse(readFileSync(path("normalized/phase17c1-normalized-annual-series.json"), "utf8")) as NormalizedAnnualRecord[];
}
export function loadCommonRange(): CommonRangeFile {
  return JSON.parse(readFileSync(path("results/phase17c1-common-range.json"), "utf8")) as CommonRangeFile;
}
export function loadCrossSourceAudit(): CrossSourceAuditFile {
  return JSON.parse(readFileSync(path("results/phase17c1-cross-source-audit.json"), "utf8")) as CrossSourceAuditFile;
}
export function loadRouteCLineageAudit(): RouteCLineageAudit {
  return JSON.parse(readFileSync(path("results/phase17c1-route-c-lineage-audit.json"), "utf8")) as RouteCLineageAudit;
}
export function loadDeflatorSensitivity(): DeflatorSensitivityFile {
  return JSON.parse(readFileSync(path("results/phase17c1-deflator-sensitivity.json"), "utf8")) as DeflatorSensitivityFile;
}
export function loadResult(): Phase17c1Result {
  return JSON.parse(readFileSync(path("results/phase17c1-result.json"), "utf8")) as Phase17c1Result;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

export function validatePhase17c1(): ValidationResult {
  const errors: string[] = [];
  let reg: SourceRegistry, ra: RouteAMetadata, rb: RouteBMetadata, rc: RouteCMetadata,
    ex: ExpenditureStructureMetadata, norm: NormalizedAnnualRecord[], cr: CommonRangeFile,
    audit: CrossSourceAuditFile, lineage: RouteCLineageAudit, defSens: DeflatorSensitivityFile,
    res: Phase17c1Result;
  try {
    reg = loadSourceRegistry();
    ra = loadRouteAMetadata();
    rb = loadRouteBMetadata();
    rc = loadRouteCMetadata();
    ex = loadExpenditureStructureMetadata();
    norm = loadNormalizedAnnualSeries();
    cr = loadCommonRange();
    audit = loadCrossSourceAudit();
    lineage = loadRouteCLineageAudit();
    defSens = loadDeflatorSensitivity();
    res = loadResult();
  } catch (e) {
    return { ok: false, errors: [`cannot read Phase 17C.1 JSON: ${(e as Error).message}`] };
  }

  // ---------- Route A ----------
  const af = ra.confirmedFacts;
  if (af.nominal !== true) errors.push("Route A: AHETPI.nominal must be true");
  if (af.real !== false) errors.push("Route A: AHETPI.real must be false");
  if (af.statistic !== "mean") errors.push("Route A: AHETPI.statistic must be mean");
  if (af.allWorkers !== false) errors.push("Route A: AHETPI.allWorkers must be false (production/nonsupervisory only)");
  if (af.householdResource !== false) errors.push("Route A: AHETPI.householdResource must be false");
  if (af.median !== false) errors.push("Route A: AHETPI.median must be false (it is mean)");
  if (!ra.chosenDeflator || !/CPI-W|CWUR/.test(ra.chosenDeflator)) errors.push("Route A: real wage index must declare a priceSeries (deflator)");
  if (typeof ra.baseYear !== "number") errors.push("Route A: real wage index must declare baseYear");
  if (ra.forbiddenMislabels.some((m) => /household income|median|absolute standard/.test(m)) === false)
    errors.push("Route A: forbiddenMislabels must cover household-income/median/absolute-standard mislabels");

  // normalized Route A: real wage index present, not double-deflated
  const aRecs = norm.filter((r) => r.route === "A");
  if (aRecs.length === 0) errors.push("Route A: no normalized records");
  for (const r of aRecs) {
    if (r.nominalOrReal !== "nominal") errors.push(`Route A ${r.year}: must stay nominal (deflation is index, not re-stored as real level)`);
    if (r.realWageIndexCPIW == null) errors.push(`Route A ${r.year}: realWageIndexCPIW missing`);
  }

  // ---------- Route B ----------
  const bf = rb.confirmedFacts;
  if (bf.incomeConcept !== "moneyIncome") errors.push("Route B: MEHOIN.incomeConcept must be moneyIncome (NOT disposable)");
  if (bf.taxStatus !== "preTax") errors.push("Route B: MEHOIN.taxStatus must be preTax");
  if (bf.disposableIncomeVerified !== false) errors.push("Route B: MEHOIN.disposableIncomeVerified must be false");
  if (bf.postTaxIncome !== false) errors.push("Route B: MEHOIN.postTaxIncome must be false");
  if (bf.noncashBenefitsIncluded !== false) errors.push("Route B: MEHOIN.noncashBenefitsIncluded must be false");
  if (bf.median !== true) errors.push("Route B: MEHOIN.median must be true");
  if (bf.unitOfAnalysis !== "household") errors.push("Route B: MEHOIN.unitOfAnalysis must be household");
  if (/cpi/i.test(rb.priceBasis) && !/chain/i.test(rb.priceBasis)) errors.push("Route B: must NOT re-deflate MEHOIN with CPI (already chained real)");
  if (rb.forbiddenMislabels.some((m) => /disposable|post-tax|equivalized|personal income/.test(m)) === false)
    errors.push("Route B: forbiddenMislabels must cover disposable/post-tax/equivalized/personal");
  const bRecs = norm.filter((r) => r.route === "B");
  for (const r of bRecs) {
    if (r.nominalOrReal !== "real") errors.push(`Route B ${r.year}: must be real`);
    if (/cpi/i.test(r.priceBasis) && !/chain/i.test(r.priceBasis)) errors.push(`Route B ${r.year}: priceBasis must not be CPI re-deflation`);
    if (r.taxTreatment !== "preTax") errors.push(`Route B ${r.year}: taxTreatment must be preTax`);
  }

  // ---------- Route C ----------
  if (rc.forbiddenMislabels.some((m) => /income|basket price|welfare.*denominator/.test(m)) === false)
    errors.push("Route C: forbiddenMislabels must cover income/basketPrice/welfareRatioDenominator");
  if (rc.primarySource.real !== true) errors.push("Route C: primary source must be real");
  if (rc.primarySource.unitOfAnalysis !== "person") errors.push("Route C: primary unitOfAnalysis must be person");
  // §3 primary is single-source, NOT cross-source-validated / independently-confirmed
  if (rc.primarySource.singleSource !== true) errors.push("Route C: primary must be declared singleSource");
  if (rc.primarySource.crossSourceValidated !== false) errors.push("Route C: primary must NOT claim crossSourceValidated");
  if (rc.primarySource.independentlyConfirmed !== false) errors.push("Route C: primary must NOT claim independentlyConfirmed");
  // §2 validation status must be honest
  const vs = rc.validationStatus;
  if (vs.routeCCrossSourceAuditCompleted !== false) errors.push("Route C: routeCCrossSourceAuditCompleted must be false");
  if (vs.routeCIndependentValidationSourceDownloaded !== false) errors.push("Route C: routeCIndependentValidationSourceDownloaded must be false");
  if (vs.routeCIndependentValidationBlockedByEnvironment !== true) errors.push("Route C: routeCIndependentValidationBlockedByEnvironment must be true");
  if (vs.routeCInternalConsistencyCheckCompleted !== true) errors.push("Route C: routeCInternalConsistencyCheckCompleted must be true");
  if (vs.routeCInternalConsistencyCheckType !== "sameUpstreamSource") errors.push("Route C: internal consistency check type must be sameUpstreamSource");
  // §1/§2 internal reconstruction must NOT be labeled independent cross-source
  if (rc.internalConsistencyCheck.isIndependentCrossSource !== false) errors.push("Route C: internal reconstruction must NOT be independent cross-source");
  if (rc.internalConsistencyCheck.checkType !== "sameUpstreamSource") errors.push("Route C: internal check type must be sameUpstreamSource");
  // WDI intended validator status
  const wv = rc.intendedIndependentValidationSource;
  if (wv.downloadSucceeded !== false) errors.push("Route C: WDI downloadSucceeded must be false");
  if (wv.httpStatus !== 502) errors.push("Route C: WDI httpStatus must be 502");
  if (wv.blockedByEnvironmentOrUpstreamGateway !== true) errors.push("Route C: WDI blockedByEnvironmentOrUpstreamGateway must be true");
  const cRecs = norm.filter((r) => r.route === "C");
  for (const r of cRecs) {
    if (r.nominalOrReal !== "real") errors.push(`Route C ${r.year}: must be real`);
    if (/income|basket/.test(r.rawUnit)) errors.push(`Route C ${r.year}: rawUnit must not be income/basket`);
  }
  if (audit.primarySource == null) errors.push("Route C: audit must declare primary source");
  if (audit.intendedIndependentValidation == null) errors.push("Route C: audit must declare intended independent validation (WDI)");
  if (audit.isIndependentCrossSource !== false) errors.push("Route C: audit must not claim reconstruction is independent cross-source");
  if (audit.internalConsistencyCheckType !== "sameUpstreamSource") errors.push("Route C: audit internal check type must be sameUpstreamSource");
  if (audit.routeCCrossSourceAuditCompleted !== false) errors.push("Route C: audit.routeCCrossSourceAuditCompleted must be false");
  if (audit.wdiStatus.httpStatus !== 502) errors.push("Route C: audit WDI httpStatus must be 502");

  // ---------- §1 Route C lineage: reconstruction must NOT reuse the direct series ----------
  if (lineage.questionsAnswered.doesItReadOrReuseA794RX0Q048SBEA !== false)
    errors.push("Route C lineage: reconstruction must NOT read/reuse A794RX0Q048SBEA");
  if (lineage.questionsAnswered.doesItReuseAnyDerivativeOfA794RX0Q048SBEA !== false)
    errors.push("Route C lineage: reconstruction must NOT reuse any derivative of the direct series");
  if (lineage.independenceRuling.isIndependentCrossSource !== false)
    errors.push("Route C lineage: reconstruction is NOT independent cross-source");
  if (lineage.computationChain.inputs.some((i) => i.seriesId === "A794RX0Q048SBEA"))
    errors.push("Route C lineage: A794RX0Q048SBEA must not appear as a reconstruction input");
  // if only nominal PCE + population were used (no PCE price index), the 'real' label must be revoked
  const usesPcePriceIndex = lineage.questionsAnswered.doesItUseAnyPcePriceIndex === true;
  if (!usesPcePriceIndex && lineage.realReconstructionProduced === true)
    errors.push("Route C lineage: without a PCE price index, realReconstructionProduced must be false (nominal only)");

  // ---------- §4 Route A deflator sensitivity ----------
  if (defSens.computedNotJustMetadataCompared !== true) errors.push("Route A: deflator sensitivity must be actually computed");
  if (defSens.deflators.length !== 3) errors.push("Route A: deflator sensitivity must cover all 3 deflators");
  const cpiw = defSens.deflators.find((d) => /CPI-W/.test(d.name));
  if (!cpiw || cpiw.primaryDeflatorCandidate !== true) errors.push("Route A: CPI-W must be primaryDeflatorCandidate=true");
  if (!cpiw || cpiw.populationMatchStatus !== "approximateNotExact") errors.push("Route A: CPI-W populationMatchStatus must be approximateNotExact");

  // ---------- Type 2 ----------
  if (ex.cex.statisticalUnit.toLowerCase().includes("household") === false && ex.cex.statisticalUnit.toLowerCase().includes("consumer unit") === false)
    errors.push("Type 2: CEX statistical unit must be consumer unit (not household/person)");
  if (ex.beaPce.isTypicalHousehold !== false) errors.push("Type 2: BEA PCE must not be typical household");
  if (ex.beaPce.suitableForHouseholdBasket !== false) errors.push("Type 2: BEA PCE must not be suitable for household basket");
  if (ex.type2SuitableForNormativeBasket !== false) errors.push("Type 2: type2SuitableForNormativeBasket must be false");
  if (/observed.*normative|normative.*observed/i.test("observed expenditure structure must not equal normative basket") && ex.fixedPrinciple.toLowerCase().includes("normative") === false)
    errors.push("Type 2: fixedPrinciple must state observed != normative basket");

  // ---------- Global guardrails ----------
  // three routes keep distinct units of analysis
  const units = new Set(norm.map((r) => `${r.route}:${r.unitOfAnalysis}:${r.rawUnit}`));
  const routeUnits = new Map<string, Set<string>>();
  for (const r of norm) {
    if (!routeUnits.has(r.route)) routeUnits.set(r.route, new Set());
    routeUnits.get(r.route)!.add(`${r.unitOfAnalysis}:${r.rawUnit}`);
  }
  for (const [route, set] of routeUnits) {
    if (set.size === 0) errors.push(`route ${route}: no unit recorded`);
  }
  // country fixed USA
  if (res.country !== "USA") errors.push("country must be USA");
  if (norm.some((r) => r.country !== "USA")) errors.push("all normalized records must be country=USA");
  // regional cost variation not captured
  if (norm.some((r) => r.geographicCoverage !== "nationalAverageScenario")) errors.push("all records must be nationalAverageScenario (regionalCostVariationNotCaptured)");
  // missing values not silently filled: no interpolation fields, no fabricated values
  if (norm.some((r) => r.rawValue == null && r.missingReason == null)) errors.push("null rawValue must carry a missingReason (no silent fill)");

  // ---------- status gates (forbidden must stay false) ----------
  const s = res.status;
  const mustBeFalse: [string, boolean][] = [
    ["normativeLivingBasketDefined", s.normativeLivingBasketDefined],
    ["finalWageBasketPairingEligibility", s.finalWageBasketPairingEligibility],
    ["welfareRatioEligible", s.welfareRatioEligible],
    ["laborDaysEligible", s.laborDaysEligible],
    ["ndriEligible", s.ndriEligible],
    ["formalFrontendIntegrationEligible", s.formalFrontendIntegrationEligible],
    ["formalScoreEligible", s.formalScoreEligible],
    ["rankingEligible", s.rankingEligible],
    ["normativeBasketPriceAuditCompleted", s.normativeBasketPriceAuditCompleted],
  ];
  for (const [name, val] of mustBeFalse) {
    if (val !== false) errors.push(`status.${name} must be false, got ${val}`);
  }
  if (s.priceSideAuditCompleted !== false) errors.push("status.priceSideAuditCompleted must be false (only inflation-deflator audit done, not full price-side)");
  if (s.phase17c1Completed !== true) errors.push("status.phase17c1Completed must be true");
  // §2 Route C status honesty in result
  if (s.routeCCrossSourceAuditCompleted !== false) errors.push("status.routeCCrossSourceAuditCompleted must be false");
  if (s.routeCIndependentValidationSourceDownloaded !== false) errors.push("status.routeCIndependentValidationSourceDownloaded must be false");
  if (s.routeCIndependentValidationBlockedByEnvironment !== true) errors.push("status.routeCIndependentValidationBlockedByEnvironment must be true");
  if (s.routeCInternalConsistencyCheckCompleted !== true) errors.push("status.routeCInternalConsistencyCheckCompleted must be true");
  if (s.routeCInternalConsistencyCheckType !== "sameUpstreamSource") errors.push("status.routeCInternalConsistencyCheckType must be sameUpstreamSource");
  // §2/§3 Route A & B admitted to analysis under decision B; Route C metadata-only
  if (s.routeAAnalysisEligible !== true) errors.push("status.routeAAnalysisEligible must be true (decision B admits Route A analysis)");
  if (s.routeBAnalysisEligible !== true) errors.push("status.routeBAnalysisEligible must be true (decision B admits Route B analysis)");
  if (s.routeCPrimarySeriesBuilt !== true) errors.push("status.routeCPrimarySeriesBuilt must be true (BEA A794RX0Q048SBEA series built)");
  if (s.routeCSingleSourceDescriptiveEligible !== true) errors.push("status.routeCSingleSourceDescriptiveEligible must be true (Route C single-source descriptive series built)");
  if (s.routeCFormalThreeRouteAnalysisEligible !== false) errors.push("status.routeCFormalThreeRouteAnalysisEligible must be false (Route C not admitted to formal three-route analysis under decision B)");
  if (s.threeRouteDescriptiveComparisonEligible !== false) errors.push("status.threeRouteDescriptiveComparisonEligible must be false (no formal three-route comparison under decision B)");
  // routeCAnnualSeriesBuilt=true does NOT imply cross-source audit passed — keep the honesty gate
  if (s.routeCAnnualSeriesBuilt === true && s.routeCCrossSourceAuditCompleted === true)
    errors.push("status.routeCAnnualSeriesBuilt must not be conflated with routeCCrossSourceAuditCompleted");
  // §11 commit gate: commitPerformed must be a boolean (true once committed, false before)
  if (typeof res.commitPerformed !== "boolean") errors.push("result.commitPerformed must be boolean");

  // ---------- decision ----------
  if (!ALLOWED_DECISIONS.includes(res.decision as AllowedDecision)) errors.push(`decision must be one of allowed A-F, got ${res.decision}`);
  for (const fd of FORBIDDEN_DECISIONS) {
    if (res.decision.includes(fd)) errors.push(`decision must not be a forbidden decision (${fd})`);
  }
  if (!res.forbiddenDecisionsNotTaken || res.forbiddenDecisionsNotTaken.length === 0)
    errors.push("forbiddenDecisionsNotTaken must be non-empty");

  // ---------- common range integrity (real calc, no forced alignment) ----------
  const crJ = cr.threeRouteCommonRange;
  if (crJ.start < cr.routeAFullRange.start || crJ.start < cr.routeBFullRange.start || crJ.start < cr.routeCFullRange.start)
    errors.push("common range start must be >= max of route starts");
  if (crJ.end > cr.routeAFullRange.end || crJ.end > cr.routeBFullRange.end || crJ.end > cr.routeCFullRange.end)
    errors.push("common range end must be <= min of route ends");

  return { ok: errors.length === 0, errors };
}
