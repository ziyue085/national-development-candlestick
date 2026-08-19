/**
 * Phase 17B source-registry loader + validator.
 * Reads data/phase17b/source-registry/wage-income-household-resource-sources.json
 * and enforces enum membership, uniqueness, required fields, representativeness,
 * and the honesty rules from the Phase 17B prompt (§13, §14, §29, plus the
 * Phase 17B final-revision fixes: §四 AHETPI, §七 resource-side pairing,
 * §八 OECD JPN unit, §十 dedup, §十一 ILOSTAT access status).
 */
import { readFileSync } from "fs";
import { join } from "path";
import {
  COMPARABILITY_STATUSES,
  DATA_TYPES,
  PROCESSING_STATUS,
  RESOURCE_TYPES,
  SOURCE_CATEGORIES,
  RESOURCE_SIDE_BASKET_POTENTIALS,
  CENTRAL_TENDENCIES,
  type ComparabilityStatus,
  type DataType,
  type ProcessingStatus,
  type ResourceType,
  type SourceCategory,
  type ResourceSideBasketPotential,
  type CentralTendency,
  type SourceRegistryEntry,
  type SourceRegistryFile,
} from "./phase17bTypes";

const REPRESENTATIVENESS_FIELDS = [
  "populationCovered", "employmentStatusCovered", "urbanRuralCoverage", "sexCoverage",
  "ageCoverage", "occupationCoverage", "skillCoverage", "industryCoverage",
  "formalInformalCoverage", "selfEmploymentCoverage", "agriculturalCoverage",
  "unemploymentCoverage", "householdResourceCoverage", "geographicCoverage",
  "incomeConcept", "centralTendency", "timeUnit", "priceAdjustment",
  "taxTreatment", "transferTreatment", "isNationalRepresentative",
] as const;

function registryPath(): string {
  return join(process.cwd(), "data/phase17b/source-registry/wage-income-household-resource-sources.json");
}

export function loadSourceRegistry(): SourceRegistryFile {
  return JSON.parse(readFileSync(registryPath(), "utf8")) as SourceRegistryFile;
}

export function knownSourceIds(): Set<string> {
  return new Set(loadSourceRegistry().sources.map((s) => s.sourceId));
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

export function validateSourceRegistry(): ValidationResult {
  const errors: string[] = [];
  let file: SourceRegistryFile;
  try {
    file = loadSourceRegistry();
  } catch (e) {
    return { ok: false, errors: [`cannot read source registry: ${(e as Error).message}`] };
  }
  if (!Array.isArray(file.sources)) return { ok: false, errors: ["sources must be an array"] };

  const ids = new Set<string>();
  for (const s of file.sources) {
    if (!s.sourceId) errors.push("source missing sourceId");
    if (ids.has(s.sourceId)) errors.push(`duplicate sourceId: ${s.sourceId}`);
    ids.add(s.sourceId);

    if (!SOURCE_CATEGORIES.includes(s.category as SourceCategory)) errors.push(`${s.sourceId}: invalid category "${s.category}"`);
    if (!DATA_TYPES.includes(s.dataType as DataType)) errors.push(`${s.sourceId}: invalid dataType "${s.dataType}"`);
    if (!COMPARABILITY_STATUSES.includes(s.comparabilityStatus as ComparabilityStatus)) errors.push(`${s.sourceId}: invalid comparabilityStatus "${s.comparabilityStatus}"`);
    if (!RESOURCE_TYPES.includes(s.resourceType as ResourceType)) errors.push(`${s.sourceId}: invalid resourceType "${s.resourceType}"`);
    if (!PROCESSING_STATUS.includes(s.processingStatus as ProcessingStatus)) errors.push(`${s.sourceId}: invalid processingStatus "${s.processingStatus}"`);
    if (!RESOURCE_SIDE_BASKET_POTENTIALS.includes(s.resourceSidePairingPotential as ResourceSideBasketPotential)) {
      errors.push(`${s.sourceId}: invalid resourceSidePairingPotential "${s.resourceSidePairingPotential}"`);
    }
    if (!/mean|median|minimum|percentile|index|aggregate/i.test(s.representativeness?.centralTendency || "")) {
      errors.push(`${s.sourceId}: centralTendency "${s.representativeness?.centralTendency}" must reference a valid tendency (mean/median/...) or 'aggregate'`);
    }
    if (!s.license) errors.push(`${s.sourceId}: missing license`);
    if (typeof s.programmaticAccess !== "boolean") errors.push(`${s.sourceId}: programmaticAccess must be boolean`);
    if (typeof s.sampleDownloaded !== "boolean") errors.push(`${s.sourceId}: sampleDownloaded must be boolean`);
    if (typeof s.fullSeriesDownloaded !== "boolean") errors.push(`${s.sourceId}: fullSeriesDownloaded must be boolean`);

    // §十一 access-status object (replaces single accessVerified bool)
    if (!s.access || typeof s.access !== "object") {
      errors.push(`${s.sourceId}: missing access status object`);
    } else {
      for (const k of ["accessMechanismIdentified","accessAttempted","httpResponseReceived","metadataRetrieved","sampleDownloaded","blockedByEnvironment","operationalAccessVerified"] as const) {
        if (typeof s.access[k] !== "boolean") errors.push(`${s.sourceId}.access.${k} must be boolean`);
      }
      // operationalAccessVerified must be reproducible: never true without a real response or sample
      const mustBeFalse = !s.sampleDownloaded && !(s.access.accessAttempted && s.access.httpResponseReceived && s.access.metadataRetrieved && !s.access.blockedByEnvironment);
      if (s.access.operationalAccessVerified && mustBeFalse) {
        errors.push(`${s.sourceId}: operationalAccessVerified=true without sample or real response`);
      }
      // ILOSTAT must NOT be operationally access-verified in this environment
      if (s.sourceId === "ILOSTAT_EARNINGS" && s.access.operationalAccessVerified) {
        errors.push("ILOSTAT_EARNINGS: operationalAccessVerified must be false (bulk 0 bytes + Cloudflare)");
      }
      if (s.sourceId === "ILOSTAT_EARNINGS" && !s.access.blockedByEnvironment) {
        errors.push("ILOSTAT_EARNINGS: blockedByEnvironment must be true");
      }
    }

    if (typeof s.theoreticalStartYear !== "number") errors.push(`${s.sourceId}: theoreticalStartYear must be number`);
    if (s.verifiedStartYear !== null && typeof s.verifiedStartYear !== "number") errors.push(`${s.sourceId}: verifiedStartYear must be number or null`);
    if (s.verifiedEndYear !== null && typeof s.verifiedEndYear !== "number") errors.push(`${s.sourceId}: verifiedEndYear must be number or null`);
    if (s.verifiedStartYear !== null && s.verifiedEndYear !== null && s.verifiedStartYear > s.verifiedEndYear) {
      errors.push(`${s.sourceId}: verifiedStartYear (${s.verifiedStartYear}) > verifiedEndYear (${s.verifiedEndYear})`);
    }
    if (!Array.isArray(s.countries) || s.countries.length === 0) errors.push(`${s.sourceId}: countries must be non-empty`);
    if (!Array.isArray(s.variables) || s.variables.length === 0) errors.push(`${s.sourceId}: variables must be non-empty`);

    // §14 representativeness required on EVERY wage/income/consumption source.
    if (!s.representativeness) {
      errors.push(`${s.sourceId}: missing representativeness block`);
    } else {
      for (const f of REPRESENTATIVENESS_FIELDS) {
        if (!(f in s.representativeness)) errors.push(`${s.sourceId}: representativeness missing field "${f}"`);
      }
      if (typeof s.representativeness.isNationalRepresentative !== "boolean") {
        errors.push(`${s.sourceId}: isNationalRepresentative must be boolean`);
      }
    }

    // §四 AHETPI wage-source-specific representativeness
    if (s.sourceId === "USA_BLS_CES") {
      if (!s.wageRepresentativeness) errors.push("USA_BLS_CES: missing wageRepresentativeness");
      else {
        const w = s.wageRepresentativeness;
        if (w.populationCovered !== "productionAndNonsupervisoryEmployees") errors.push("USA_BLS_CES.wageRepresentativeness.populationCovered must be productionAndNonsupervisoryEmployees");
        if (w.sectorCoverage !== "totalPrivate") errors.push("USA_BLS_CES.wageRepresentativeness.sectorCoverage must be totalPrivate");
        if (w.managementCoverage !== "excluded") errors.push("USA_BLS_CES.wageRepresentativeness.managementCoverage must be excluded");
        if (w.selfEmploymentCoverage !== "excluded") errors.push("USA_BLS_CES.wageRepresentativeness.selfEmploymentCoverage must be excluded");
        if (w.householdResourceCoverage !== false) errors.push("USA_BLS_CES.wageRepresentativeness.householdResourceCoverage must be false");
        if (w.householdResourceRepresentativeness !== false) errors.push("USA_BLS_CES.wageRepresentativeness.householdResourceRepresentativeness must be false");
        if (w.nationalWorkerResourceRepresentativeness !== "limited") errors.push("USA_BLS_CES.wageRepresentativeness.nationalWorkerResourceRepresentativeness must be 'limited'");
        if (w.longRunEmployeeWageProxyFeasible !== true) errors.push("USA_BLS_CES.wageRepresentativeness.longRunEmployeeWageProxyFeasible must be true");
      }
      // AHETPI must never be claimed nationally representative
      if (s.representativeness && s.representativeness.isNationalRepresentative !== false) {
        errors.push("USA_BLS_CES: isNationalRepresentative must be false (production/nonsupervisory only)");
      }
      if (s.representativeness && !/production and nonsupervisory/i.test(s.representativeness.populationCovered)) {
        errors.push("USA_BLS_CES: populationCovered must reference production and nonsupervisory employees");
      }
    }

    // §五 MEHOIN USA household-income boundaries
    if (s.sourceId === "USA_CENSUS_CPS") {
      if (!s.householdIncomeRepresentativeness) errors.push("USA_CENSUS_CPS: missing householdIncomeRepresentativeness");
      else {
        const h = s.householdIncomeRepresentativeness;
        if (h.resourceType !== "householdIncome") errors.push("USA_CENSUS_CPS: resourceType must be householdIncome");
        if (h.centralTendency !== "median") errors.push("USA_CENSUS_CPS: centralTendency must be median");
        if (h.priceAdjustment !== "real") errors.push("USA_CENSUS_CPS: priceAdjustment must be real");
        if (h.householdConcept !== "household") errors.push("USA_CENSUS_CPS: householdConcept must be household");
        if (h.verifiedStartYear !== 1984) errors.push("USA_CENSUS_CPS: verifiedStartYear must be 1984");
        if (h.cannotSubstituteWage !== true) errors.push("USA_CENSUS_CPS: cannotSubstituteWage must be true");
        if (h.notDirectlyComparableWithOECDAvgWage !== true) errors.push("USA_CENSUS_CPS: notDirectlyComparableWithOECDAvgWage must be true");
      }
      if (s.verifiedStartYear !== 1984) errors.push("USA_CENSUS_CPS: verifiedStartYear must be 1984");
    }

    // §六 WDI consumption must not be a basket price / welfare-ratio denominator
    if (s.sourceId === "WORLD_BANK_WDI_CONSUMPTION") {
      if (s.resourceType !== "householdConsumption") errors.push("WORLD_BANK_WDI_CONSUMPTION: resourceType must be householdConsumption");
      if (s.resourceSidePairingPotential === "resourceSideEligibleCandidate" || s.resourceSidePairingPotential === "resourceSideConditionallyEligibleCandidate") {
        errors.push("WORLD_BANK_WDI_CONSUMPTION: consumption route C is NOT a wage-basket pairing resource");
      }
    }

    // §七 resource-side pairing: a full pairing candidate must have a real wage/income resource, not pure consumption
    if (s.resourceSidePairingPotential === "resourceSideEligibleCandidate" || s.resourceSidePairingPotential === "resourceSideConditionallyEligibleCandidate") {
      if (s.resourceType === "householdConsumption") {
        errors.push(`${s.sourceId}: consumption route C cannot be a wage-basket resource-side pairing candidate`);
      }
    }

    // ---- Honesty rules ----
    if (!s.sampleDownloaded && (s.processingStatus === "standardizationPrototyped" || s.processingStatus === "fullSeriesDownloaded")) {
      errors.push(`${s.sourceId}: processingStatus=${s.processingStatus} but sampleDownloaded=false`);
    }
    if (s.fullSeriesDownloaded && !s.sampleDownloaded) {
      errors.push(`${s.sourceId}: fullSeriesDownloaded=true but sampleDownloaded=false`);
    }
    const notActuallyVerified = ["notInvestigated", "sourceIdentified", "accessVerified", "metadataVerified", "blocked"].includes(s.processingStatus);
    if (notActuallyVerified && s.verifiedStartYear !== null) {
      errors.push(`${s.sourceId}: processingStatus=${s.processingStatus} but verifiedStartYear=${s.verifiedStartYear} (unverified year written)`);
    }
    if (s.sampleDownloaded && s.fullSeriesDownloaded) {
      errors.push(`${s.sourceId}: sampleDownloaded and fullSeriesDownloaded both true (sample mislabeled as full series)`);
    }
  }

  // §29: city / employee / formal-only wage source can NEVER be isNationalRepresentative=true.
  for (const s of file.sources) {
    if (!s.representativeness) continue;
    const r = s.representativeness;
    const text = `${r.urbanRuralCoverage} ${r.employmentStatusCovered} ${r.formalInformalCoverage} ${r.populationCovered}`;
    const restricted = /city|urban unit|urban only|employees? \(|production|full-time|establishment|payroll|formal sector only|formal \(/i.test(text);
    const bothCovered = /both|urban\+rural|combined/.test(r.urbanRuralCoverage);
    if (restricted && !bothCovered && r.isNationalRepresentative === true) {
      errors.push(`${s.sourceId}: city/employee/formal-only source cannot be isNationalRepresentative=true`);
    }
  }

  // §3 / §10 source-count + dedup reconciliation.
  const meta = file.meta || {};
  if (typeof meta.actualSourceCount === "number" && meta.actualSourceCount !== file.sources.length) {
    errors.push(`meta.actualSourceCount (${meta.actualSourceCount}) != sources.length (${file.sources.length})`);
  }
  if (typeof meta.uniqueSourceIdCount === "number" && meta.uniqueSourceIdCount !== ids.size) {
    errors.push(`meta.uniqueSourceIdCount (${meta.uniqueSourceIdCount}) != distinct sourceId count (${ids.size})`);
  }
  if (meta.duplicateSourceIdCount !== 0) {
    errors.push(`meta.duplicateSourceIdCount must be 0, got ${meta.duplicateSourceIdCount}`);
  }
  const cc = meta.categoryCounts;
  if (cc) {
    const byCat: Record<string, number> = {};
    for (const s of file.sources) byCat[s.category] = (byCat[s.category] || 0) + 1;
    for (const [cat, n] of Object.entries(byCat)) {
      if (cc[cat] !== n) errors.push(`categoryCounts.${cat} (${cc[cat]}) != actual ${n}`);
    }
  }

  return { ok: errors.length === 0, errors };
}
