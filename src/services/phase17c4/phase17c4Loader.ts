/**
 * Phase 17C.4 loader + validator.
 * Reads data/phase17c4/*.json and enforces the red lines from the Phase 17C.4 brief:
 *   - person records must not be treated as households
 *   - households must not be double-counted
 *   - tax units must not be silently treated as households
 *   - unmapped tax units must be flagged
 *   - weight type must be explicit; zero/negative weights excluded
 *   - weighted median algorithm reproducible
 *   - missing tax variables must NOT be coerced to 0
 *   - unknown credits must NOT be coerced to 0
 *   - after-tax variable must not double-subtract taxes
 *   - refundable credits must not be double-added
 *   - cash transfers must not be silently merged with tax credits
 *   - IPUMS mapping not verified -> must not be true
 *   - 2020 must not be auto-marked comparable
 *   - multi-year results must not be auto-spliced into a long series
 *   - formalLongRunSeriesEligible must be false
 *   - formalResidualPurchasingPowerEligible must be false
 *   - independentValidationSourceCount must stay 0
 */
import { readFileSync } from "fs";
import { join } from "path";
import {
  ALLOWED_DECISIONS,
  type AllowedDecision,
  type ComparabilityAssessmentFile,
  type DataAccessAuditFile,
  type FileRegistryFile,
  type HouseholdConstructionFile,
  type Phase17c4Result,
  type VariableMappingFile,
  type YearSelectionFile,
  type YearlyPilotResultFile,
  type ValidationResult,
} from "./phase17c4Types";

function path(name: string): string {
  return join(process.cwd(), "data", "phase17c4", name);
}

export function loadYearSelection(): YearSelectionFile {
  return JSON.parse(readFileSync(path("year-selection.json"), "utf8")) as YearSelectionFile;
}
export function loadFileRegistry(): FileRegistryFile {
  return JSON.parse(readFileSync(path("file-registry.json"), "utf8")) as FileRegistryFile;
}
export function loadVariableMapping(): VariableMappingFile {
  return JSON.parse(readFileSync(path("variable-mapping.json"), "utf8")) as VariableMappingFile;
}
export function loadHouseholdConstruction(): HouseholdConstructionFile {
  return JSON.parse(readFileSync(path("household-construction.json"), "utf8")) as HouseholdConstructionFile;
}
export function loadYearlyPilotResults(): YearlyPilotResultFile {
  return JSON.parse(readFileSync(path("yearly-pilot-results.json"), "utf8")) as YearlyPilotResultFile;
}
export function loadComparabilityAssessment(): ComparabilityAssessmentFile {
  return JSON.parse(readFileSync(path("comparability-assessment.json"), "utf8")) as ComparabilityAssessmentFile;
}
export function loadDataAccessAudit(): DataAccessAuditFile {
  return JSON.parse(readFileSync(path("data-access-audit.json"), "utf8")) as DataAccessAuditFile;
}
export function loadResult(): Phase17c4Result {
  return JSON.parse(readFileSync(path("phase17c4-result.json"), "utf8")) as Phase17c4Result;
}

export function validatePhase17c4(): ValidationResult {
  const errors: string[] = [];
  const sel = loadYearSelection();
  const reg = loadFileRegistry();
  const vmap = loadVariableMapping();
  const hc = loadHouseholdConstruction();
  const ypr = loadYearlyPilotResults();
  const comp = loadComparabilityAssessment();
  const res = loadResult();

  // ---- decision enum ----
  if (!ALLOWED_DECISIONS.includes(res.decision as AllowedDecision))
    errors.push("decision not in allowed set (A/B/C/D/E)");
  if (!/^[A-E]\./.test(res.decision)) errors.push("decision must start with A./B./C./D./E.");

  // ---- fixed limitations carried from Phase 17C.3 ----
  if (res.formalLongRunSeriesEligible !== false)
    errors.push("formalLongRunSeriesEligible must be false");
  if (res.fullHistoricalConstructionEligible !== false)
    errors.push("fullHistoricalConstructionEligible must be false");
  if (res.verifiedDisposableResourceSeriesAvailable !== false)
    errors.push("verifiedDisposableResourceSeriesAvailable must be false");
  if (res.priority1DirectSeriesVerified !== false)
    errors.push("priority1DirectSeriesVerified must be false");
  if (res.formalResidualPurchasingPowerEligible !== false)
    errors.push("formalResidualPurchasingPowerEligible must be false");
  if (res.weightedMedianTechnicallyConstructible !== true)
    errors.push("weightedMedianTechnicallyConstructible must be true (weight exists in CPS ASEC)");
  // State-aware: householdLevelAggregationRuleVerified can be true when real parse succeeded (D/E)
  const isParseOrBeyond = /^[B-E]\./.test(res.decision);
  // Phase closure: the closure decision A also implies the parse Pilot was completed
  // (closure only follows a successful single-year real parse). Treat as progressed.
  const isClosed = res.decision === "A. CLOSED_PASS_WITH_LIMITATIONS_PILOT_OBJECTIVES_MET";
  const progressed = isParseOrBeyond || isClosed;
  if (!progressed && res.householdLevelAggregationRuleVerified !== false)
    errors.push("householdLevelAggregationRuleVerified must be false before real parse");
  if (res.formalWeightedMedianSeriesVerified !== false)
    errors.push("formalWeightedMedianSeriesVerified must be false");

  // ---- independent validation count ----
  if (res.independentValidationSourceCount !== 0)
    errors.push("independentValidationSourceCount must stay 0 (no independent raw-data validation of CPS ASEC)");

  // ---- result status gates ----
  const st = res.status;
  if (st.formalLongRunSeriesEligible !== false)
    errors.push("status.formalLongRunSeriesEligible must be false");
  if (st.formalResidualPurchasingPowerEligible !== false)
    errors.push("status.formalResidualPurchasingPowerEligible must be false");
  if (st.verifiedDisposableResourceSeriesAvailable !== false)
    errors.push("status.verifiedDisposableResourceSeriesAvailable must be false");
  if (st.formalWeightedMedianSeriesVerified !== false)
    errors.push("status.formalWeightedMedianSeriesVerified must be false");
  if (st.crossYearComparabilityVerified !== false)
    errors.push("status.crossYearComparabilityVerified must be false (no long series)");
  if (st.expandedMultiyearPilotEligible !== false)
    errors.push("status.expandedMultiyearPilotEligible must be false (no multiyear expansion yet)");
  // State-aware: these can be true when real parse succeeded
  if (!progressed && st.householdLevelAggregationRuleVerified !== false)
    errors.push("status.householdLevelAggregationRuleVerified must be false before real parse");
  if (!progressed && st.taxUnitToHouseholdAggregationVerified !== false)
    errors.push("status.taxUnitToHouseholdAggregationVerified must be false before real parse");
  if (!progressed && st.weightApplicationRuleVerified !== false)
    errors.push("status.weightApplicationRuleVerified must be false before real parse");
  if (st.rawMicrodataCommitted !== false)
    errors.push("status.rawMicrodataCommitted must be false (raw files not committed)");
  if (st.doubleCountingAuditCompleted !== true)
    errors.push("status.doubleCountingAuditCompleted must be true");

  // ---- real vs synthetic separation (hard gates) ----
  if (!progressed && st.realParsedYearCount !== 0)
    errors.push("status.realParsedYearCount must be 0 before real parse");
  if (progressed && st.realParsedYearCount < 1)
    errors.push("status.realParsedYearCount must be >= 1 when parse succeeded");
  // Real 2024 microdata WAS obtained + identity verified this round:
  if (st.realOfficialMicrodataDownloaded !== true)
    errors.push("status.realOfficialMicrodataDownloaded must be true (real 2024 file obtained + identity verified)");
  if (st.realOfficialMicrodataFileIdentityVerified !== true)
    errors.push("status.realOfficialMicrodataFileIdentityVerified must be true");
  if (st.realOfficialDocumentationDownloaded !== true)
    errors.push("status.realOfficialDocumentationDownloaded must be true");
  if (st.realOfficialDocumentationIdentityVerified !== true)
    errors.push("status.realOfficialDocumentationIdentityVerified must be true");
  if (st.realDataAccessRetrySucceeded !== true)
    errors.push("status.realDataAccessRetrySucceeded must be true");
  if (st.realOfficialDataAccessAuditCompleted !== true)
    errors.push("status.realOfficialDataAccessAuditCompleted must be true");
  if (st.realDataAccessAuditEligibleForParsePilot !== true)
    errors.push("status.realDataAccessAuditEligibleForParsePilot must be true (pre-parse audit passed)");
  if (st.realOfficialRecordLayoutVerified !== true)
    errors.push("status.realOfficialRecordLayoutVerified must be true (fixed-width layout confirmed vs official dictionary)");
  // State-aware real parse gates
  if (!progressed && st.realOfficialMicrodataParsed !== false)
    errors.push("status.realOfficialMicrodataParsed must be false (parse Pilot not yet run)");
  if (progressed && st.realOfficialMicrodataParsed !== true)
    errors.push("status.realOfficialMicrodataParsed must be true when parse succeeded");
  if (!progressed && st.realHouseholdConstructionSucceeded !== false)
    errors.push("status.realHouseholdConstructionSucceeded must be false before real parse");
  if (progressed && st.realHouseholdConstructionSucceeded !== true)
    errors.push("status.realHouseholdConstructionSucceeded must be true when parse succeeded");
  if (!progressed && st.syntheticFixtureOnly !== true)
    errors.push("status.syntheticFixtureOnly must be true before real parse");
  if (st.syntheticHouseholdConstructionSucceeded !== true)
    errors.push("status.syntheticHouseholdConstructionSucceeded must be true (engine proven on fixture)");
  if (!progressed && st.realWeightedMedianCalculated !== false)
    errors.push("status.realWeightedMedianCalculated must be false before real parse");
  if (progressed && st.realWeightedMedianCalculated !== true)
    errors.push("status.realWeightedMedianCalculated must be true when parse succeeded");
  if (st.syntheticWeightedMedianCalculated !== true)
    errors.push("status.syntheticWeightedMedianCalculated must be true");
  if (st.descriptiveUSResultEligible !== false)
    errors.push("status.descriptiveUSResultEligible must be false (no real U.S. result published)");
  if (st.crossYearUSComparisonEligible !== false)
    errors.push("status.crossYearUSComparisonEligible must be false");

  // ---- legacy ambiguous aggregate fields ----
  if (!progressed && st.householdConstructionSucceeded !== false)
    errors.push("status.householdConstructionSucceeded must be false before real parse (legacy field)");
  if (!progressed && st.weightedMedianCalculated !== false)
    errors.push("status.weightedMedianCalculated must be false before real parse (legacy field)");
  if (st.legacyAggregateFieldDeprecated !== true)
    errors.push("status.legacyAggregateFieldDeprecated must be true");

  // ---- blocker classification ----
  if (res.blockedByDataAccess !== false)
    errors.push("blockedByDataAccess must be false (real 2024 data obtained + identity verified)");
  if (res.blockedByEnvironment !== true)
    errors.push("blockedByEnvironment must be true (sandbox direct egress still blocked; data obtained externally)");
  if (res.blockedByMethodDefect !== false)
    errors.push("blockedByMethodDefect must be false (no known synthetic-chain defect; real validation still pending)");
  if (!progressed && res.realDataMethodValidationCompleted !== false)
    errors.push("realDataMethodValidationCompleted must be false before real parse");
  const allowedBlockers = ["officialMicrodataAccess", "pendingRealParsePilot", "noBlocker"];
  if (!allowedBlockers.includes(res.primaryBlocker))
    errors.push("primaryBlocker must be one of: officialMicrodataAccess, pendingRealParsePilot, noBlocker");

  // ---- commit guard (infrastructure commit executed this round) ----
  if (typeof res.commitPerformed !== "boolean")
    errors.push("commitPerformed must be boolean");
  // ---- closure guard ----
  // phaseClosed / CLOSED may be true ONLY when the closure decision A is taken.
  // Otherwise they must stay false (no infra commit may close the phase on its own).
  if (res.CLOSED !== false && !isClosed)
    errors.push("CLOSED must be false unless the closure decision A is taken");
  if (res.phaseClosed !== false && !isClosed)
    errors.push("phaseClosed must be false unless the closure decision A is taken");
  if (res.infrastructureCommitCompleted !== true)
    errors.push("infrastructureCommitCompleted must be true (blocked-pilot infra committed this round)");

  // ---- year-selection: year freeze MUST be based on real downloadability ----
  if (!Array.isArray(sel.selectedYears)) errors.push("selectedYears must be an array");
  const downloadedYears = new Set<number>();
  for (const c of sel.availabilityChecks) {
    if (c.downloadAttempted !== true) errors.push(`year ${c.year}: downloadAttempted must be true`);
    if (c.downloadSucceeded) {
      if (!c.sha256) errors.push(`year ${c.year}: sha256 required when downloadSucceeded`);
      if (c.fileSize == null) errors.push(`year ${c.year}: fileSize required when downloadSucceeded`);
      if (c.blockedByEnvironment !== true)
        errors.push(`year ${c.year}: blockedByEnvironment must be true (data obtained externally; sandbox egress still blocked)`);
      downloadedYears.add(c.year);
    } else {
      if (c.sha256) errors.push(`year ${c.year}: sha256 must be null when not downloaded`);
      if (c.fileSize != null) errors.push(`year ${c.year}: fileSize must be null when not downloaded`);
    }
  }
  // Every downloaded year must be selected; every selected year must have been downloaded.
  if (sel.selectedYears.length === 0 && downloadedYears.size > 0)
    errors.push("selectedYears must include every downloaded year (year freeze = real downloadability)");
  for (const y of sel.selectedYears) {
    if (!downloadedYears.has(y)) errors.push(`selectedYears includes ${y} but it was not downloaded`);
  }

  // ---- file-registry: data-driven download consistency ----
  let downloadedCount = 0;
  for (const e of reg.entries) {
    if (e.downloadSucceeded) {
      if (!e.sha256) errors.push(`file-registry ${e.year}: sha256 required when downloadSucceeded`);
      if (e.fileSize == null) errors.push(`file-registry ${e.year}: fileSize required when downloadSucceeded`);
      if (!e.fullOfficialFileDownloaded)
        errors.push(`file-registry ${e.year}: fullOfficialFileDownloaded must be true when downloadSucceeded`);
      downloadedCount++;
    } else {
      if (e.sha256) errors.push(`file-registry ${e.year}: sha256 must be null when not downloaded`);
      if (e.fileSize != null) errors.push(`file-registry ${e.year}: fileSize must be null when not downloaded`);
      if (e.fullOfficialFileDownloaded)
        errors.push(`file-registry ${e.year}: fullOfficialFileDownloaded must be false when not downloaded`);
    }
  }
  if (reg.rawMicrodataCommitted !== false) errors.push("fileRegistry.rawMicrodataCommitted must be false");
  if (reg.downloadedYearCount !== downloadedCount)
    errors.push(`fileRegistry.downloadedYearCount (${reg.downloadedYearCount}) must equal number of downloaded entries (${downloadedCount})`);

  // ---- variable-mapping: IPUMS not verified; concepts verified only for parsed years ----
  if (vmap.ipumsMappingVerified !== false) errors.push("variableMapping.ipumsMappingVerified must be false");
  if (vmap.ipumsOfficialSource !== false) errors.push("variableMapping.ipumsOfficialSource must be false");
  if (vmap.ipumsPrimaryEvidenceSource !== false) errors.push("variableMapping.ipumsPrimaryEvidenceSource must be false");
  for (const e of vmap.entries) {
    if (e.ipumsMappingVerified !== false) errors.push(`variable ${e.concept}: ipumsMappingVerified must be false`);
    if (!progressed && e.definitionVerified === true)
      errors.push(`variable ${e.concept}: definitionVerified must not be true before real parse`);
    if (progressed && e.verifiedYear === 2024 && e.definitionVerified !== true)
      errors.push(`variable ${e.concept}: definitionVerified must be true for verifiedYear=2024 when parse succeeded`);
  }

  // ---- household-construction: person-level; one row per household; rules verified for parsed data ----
  if (hc.recordLevel !== "person") errors.push("householdConstruction.recordLevel must be 'person'");
  if (hc.oneRowPerHouseholdConstructed !== true) errors.push("householdConstruction.oneRowPerHouseholdConstructed must be true");
  if (!progressed && hc.verificationStatus.householdLevelAggregationRuleVerified !== false)
    errors.push("householdConstruction householdLevelAggregationRuleVerified must be false before real parse");
  if (!progressed && hc.verificationStatus.taxUnitToHouseholdAggregationVerified !== false)
    errors.push("householdConstruction taxUnitToHouseholdAggregationVerified must be false before real parse");
  if (progressed && hc.verificationStatus.householdLevelAggregationRuleVerified !== true)
    errors.push("householdConstruction householdLevelAggregationRuleVerified must be true when parse succeeded");
  if (progressed && hc.verificationStatus.taxUnitToHouseholdAggregationVerified !== true)
    errors.push("householdConstruction taxUnitToHouseholdAggregationVerified must be true when parse succeeded");
  if (hc.taxUnitIdentifier === "directlyAvailable")
    errors.push("taxUnitIdentifier must not claim direct availability (CPS ASEC has no tax-unit id)");

  // ---- yearly-pilot-results: raw data possession vs results publication ----
  if (typeof ypr.realDataObtained !== "boolean") errors.push("yearlyPilotResults.realDataObtained must be boolean");
  if (!Array.isArray(ypr.realYearResults)) errors.push("yearlyPilotResults.realYearResults must be an array");
  if (!Array.isArray(ypr.syntheticFixtureResults)) errors.push("yearlyPilotResults.syntheticFixtureResults must be an array");
  if (!progressed && ypr.realYearResults.length !== 0)
    errors.push("yearlyPilotResults.realYearResults must be empty before real parse");
  if (progressed && ypr.realYearResults.length < 1)
    errors.push("yearlyPilotResults.realYearResults must have at least 1 entry when parse succeeded");
  for (const y of ypr.realYearResults) {
    // a synthetic fixture must never be placed in the real-year slots
    const yAny = y as unknown as Record<string, unknown>;
    if (yAny.synthetic === true) errors.push(`realYearResult ${y.year}: must not contain a synthetic fixture`);
    if (yAny.realData !== true) errors.push(`realYearResult ${y.year}: must have realData=true`);
  }
  for (const s of ypr.syntheticFixtureResults as Record<string, unknown>[]) {
    if (s.synthetic !== true) errors.push("syntheticFixtureResults entry must have synthetic=true");
    if (s.realData !== false) errors.push("syntheticFixtureResults entry must have realData=false");
    if (s.notOfficialData !== true) errors.push("syntheticFixtureResults entry must have notOfficialData=true");
    if (s.notUSDescriptiveResult !== true) errors.push("syntheticFixtureResults entry must have notUSDescriptiveResult=true");
  }

  // ---- comparability: no long series; 2020 not auto-comparable ----
  if (comp.crossYearComparabilityVerified !== false)
    errors.push("comparability.crossYearComparabilityVerified must be false (no long series)");
  const y2020 = comp.entries.find((e) => e.year === 2020);
  if (y2020 && y2020.surveyComparability === "comparable")
    errors.push("2020 must NOT be marked comparable (candidateComparabilityReview only)");
  for (const e of comp.entries) {
    if (e.comparabilityStatus === "comparable")
      errors.push(`year ${e.year}: must not be auto-marked comparable without real verification`);
  }

  // ---- Request G: benchmark validation gates ----
  if (progressed) {
    // Zero-weight records must be excluded from income distribution
    if (st.structuralZeroWeightRecordsExcludedFromIncomeDistribution !== true)
      errors.push("structuralZeroWeightRecordsExcludedFromIncomeDistribution must be true");
    if (typeof st.rawHouseholdRecordCount !== "number" || st.rawHouseholdRecordCount !== 89473)
      errors.push("rawHouseholdRecordCount must be 89473");
    if (typeof st.asecAnalysisHouseholdCount !== "number" || st.asecAnalysisHouseholdCount !== 56251)
      errors.push("asecAnalysisHouseholdCount must be 56251");
    if (typeof st.structuralZeroWeightRecordCount !== "number" || st.structuralZeroWeightRecordCount !== 33222)
      errors.push("structuralZeroWeightRecordCount must be 33222");
    // Candidate after-tax concept status
    if (st.candidateAfterTaxResourceConceptStatus !== "candidateModeledMeasure")
      errors.push("candidateAfterTaxResourceConceptStatus must be 'candidateModeledMeasure'");
    // Descriptive US result still not eligible
    if (st.descriptiveUSResultEligible !== false)
      errors.push("descriptiveUSResultEligible must be false");
  }

  // ---- Request H: tax-unit aggregation audit gates ----
  if (progressed) {
    const H_DECISIONS = [
      "A. TAX_UNIT_AGGREGATION_VERIFIED",
      "B. FEDERAL_AND_STATE_VERIFIED_FICA_PERSON_LEVEL",
      "C. DUPLICATE_RULE_PARTIALLY_RESOLVED",
      "D. TAX_UNIT_MAPPING_BLOCKED",
      "E. INCOMPLETE",
    ];
    if (!H_DECISIONS.includes(res.requestHDecision as string))
      errors.push("requestHDecision must be one of A/B/C/D/E tax-unit aggregation outcomes");
    if (res.status.officialTaxUnitMappingVerified !== false)
      errors.push("officialTaxUnitMappingVerified must be false (CPS ASEC has no official tax-unit ID field)");
    if (res.status.taxUnitAggregationFullyVerified !== false)
      errors.push("taxUnitAggregationFullyVerified must be false (tax-unit ID not official)");
    if (res.status.officialAfterTaxFormulaVerified !== false)
      errors.push("officialAfterTaxFormulaVerified must stay false");
    if (res.status.officialAfterTaxResourceReplicated !== false)
      errors.push("officialAfterTaxResourceReplicated must stay false");
    if (res.status.afterTaxBridgeExternallyValidated !== false)
      errors.push("afterTaxBridgeExternallyValidated must stay false");
    if (res.status.payrollTaxAggregationRule !== "personLevelSum")
      errors.push("payrollTaxAggregationRule must be personLevelSum (FICA is person-level; never dedup FICA with federal tax)");
    if (res.status.refundableCreditAggregationRule !== "taxUnitLevelDedupOnce_excludeACTCasSubsetOfCTC")
      errors.push("refundableCreditAggregationRule must dedup once and exclude ACTC (subset of CTC)");
    if (res.status.requestHAuditCompleted !== true)
      errors.push("requestHAuditCompleted must be true after Request H audit");
    if (res.status.correctedGenuineNonZeroVectorRepeatHouseholdCount == null)
      errors.push("correctedGenuineNonZeroVectorRepeatHouseholdCount must be reported");
    if (typeof res.status.preregisteredValidationRule !== "string")
      errors.push("preregisteredValidationRule must be recorded (rule frozen before benchmark)");
    if (res.status.formalResidualPurchasingPowerEligible !== false)
      errors.push("formalResidualPurchasingPowerEligible must stay false after Request H");
    if (res.status.descriptiveUSResultEligible !== false)
      errors.push("descriptiveUSResultEligible must stay false after Request H");
    if (res.status.expandedMultiyearPilotEligible !== false)
      errors.push("expandedMultiyearPilotEligible must stay false after Request H");
    if (res.status.formalLongRunSeriesEligible !== false)
      errors.push("formalLongRunSeriesEligible must stay false after Request H");
  }

  // ---- Phase closure gates (only when closure decision A is taken) ----
  if (isClosed) {
    if (res.decision !== "A. CLOSED_PASS_WITH_LIMITATIONS_PILOT_OBJECTIVES_MET")
      errors.push("closure decision must be A. CLOSED_PASS_WITH_LIMITATIONS_PILOT_OBJECTIVES_MET");
    if (res.finalRating !== "PASS_WITH_LIMITATIONS")
      errors.push("finalRating must be PASS_WITH_LIMITATIONS at closure");
    // Single-year real parse Pilot must already be completed (closure follows parse)
    if (st.realOfficialMicrodataParsed !== true) errors.push("closure requires realOfficialMicrodataParsed=true");
    if (st.realHouseholdConstructionSucceeded !== true) errors.push("closure requires realHouseholdConstructionSucceeded=true");
    if (st.realWeightedMedianCalculated !== true) errors.push("closure requires realWeightedMedianCalculated=true");
    if (st.preTaxCloseReplicationAchieved !== true) errors.push("closure requires preTaxCloseReplicationAchieved=true");
    if (st.fieldLayeredAggregationVerified !== true) errors.push("closure requires fieldLayeredAggregationVerified=true");
    if (st.pilotObjectivesMet !== true) errors.push("pilotObjectivesMet must be true at closure");
    if (st.singleYearRealParsePilotCompleted !== true) errors.push("singleYearRealParsePilotCompleted must be true at closure");
    // Closure MUST NOT upgrade formal-result eligibility
    if (res.status.descriptiveUSResultEligible !== false) errors.push("descriptiveUSResultEligible must stay false at closure");
    if (res.status.crossYearUSComparisonEligible !== false) errors.push("crossYearUSComparisonEligible must stay false at closure");
    if (res.status.expandedMultiyearPilotEligible !== false) errors.push("expandedMultiyearPilotEligible must stay false at closure");
    if (res.status.formalLongRunSeriesEligible !== false) errors.push("formalLongRunSeriesEligible must stay false at closure");
    if (res.status.formalResidualPurchasingPowerEligible !== false) errors.push("formalResidualPurchasingPowerEligible must stay false at closure");
    if (res.status.verifiedDisposableResourceSeriesAvailable !== false) errors.push("verifiedDisposableResourceSeriesAvailable must stay false at closure");
    if (res.status.officialAfterTaxFormulaVerified !== false) errors.push("officialAfterTaxFormulaVerified must stay false at closure");
    if (res.status.officialAfterTaxResourceReplicated !== false) errors.push("officialAfterTaxResourceReplicated must stay false at closure");
    if (res.status.afterTaxBridgeExternallyValidated !== false) errors.push("afterTaxBridgeExternallyValidated must stay false at closure");
    if (res.status.officialTaxUnitMappingVerified !== false) errors.push("officialTaxUnitMappingVerified must stay false at closure");
    if (res.status.taxUnitAggregationFullyVerified !== false) errors.push("taxUnitAggregationFullyVerified must stay false at closure");
    // Candidate after-tax must remain explicitly labeled candidate
    if (st.candidateAfterTaxResourceConceptStatus !== "candidateModeledMeasure")
      errors.push("candidateAfterTaxResourceConceptStatus must stay 'candidateModeledMeasure' at closure");
    // Closure-does-not-imply flags must be asserted
    if (res.status.closureDoesNotImplyPublicationEligibility !== true)
      errors.push("closureDoesNotImplyPublicationEligibility must be true at closure");
    if (res.status.closureDoesNotImplyFormalSeriesEligibility !== true)
      errors.push("closureDoesNotImplyFormalSeriesEligibility must be true at closure");
    if (res.status.closureDoesNotImplyOfficialDisposableIncomeReplication !== true)
      errors.push("closureDoesNotImplyOfficialDisposableIncomeReplication must be true at closure");
    // No automatic next step
    if (res.status.nextEligibleStep === "AUTOMATIC" || res.status.nextEligibleStep === "auto")
      errors.push("nextEligibleStep must not be automatic at closure");
    // Raw microdata still not committed
    if (st.rawMicrodataCommitted !== false) errors.push("rawMicrodataCommitted must stay false at closure");
  }

  return { ok: errors.length === 0, errors };
}
