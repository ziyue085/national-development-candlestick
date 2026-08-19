/**
 * Phase 16 source-registry loader + validator.
 * Reads data/phase16/source-registry/historical-living-standard-sources.json
 * and enforces enum membership, uniqueness, required fields, category,
 * processing-status enum, evidence level, and wage-representativeness rules.
 */
import { readFileSync } from "fs";
import { join } from "path";
import {
  COMPARABILITY_STATUSES,
  DATA_TYPES,
  EVIDENCE_LEVELS,
  PROCESSING_STATUS,
  SOURCE_CATEGORIES,
  type ComparabilityStatus,
  type DataType,
  type EvidenceLevel,
  type ProcessingStatus,
  type SourceCategory,
  type SourceRegistryEntry,
} from "./phase16Types";

function registryPath(): string {
  return join(process.cwd(), "data/phase16/source-registry/historical-living-standard-sources.json");
}

export interface SourceRegistryFile {
  meta: {
    enums: Record<string, readonly string[]>;
    actualSourceCount?: number;
    categoryCounts?: Record<string, number>;
    [k: string]: unknown;
  };
  sources: SourceRegistryEntry[];
}

export function loadSourceRegistry(): SourceRegistryFile {
  const raw = JSON.parse(readFileSync(registryPath(), "utf8")) as SourceRegistryFile;
  return raw;
}

export function knownSourceIds(): Set<string> {
  return new Set(loadSourceRegistry().sources.map((s) => s.sourceId));
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

const WAGE_CATEGORIES: SourceCategory[] = ["wages", "macroWagesHistorical"];

export function validateSourceRegistry(): ValidationResult {
  const errors: string[] = [];
  let file: SourceRegistryFile;
  try {
    file = loadSourceRegistry();
  } catch (e) {
    return { ok: false, errors: [`cannot read source registry: ${(e as Error).message}`] };
  }
  if (!Array.isArray(file.sources)) {
    return { ok: false, errors: ["sources must be an array"] };
  }
  const ids = new Set<string>();
  for (const s of file.sources) {
    if (!s.sourceId) errors.push("source missing sourceId");
    if (ids.has(s.sourceId)) errors.push(`duplicate sourceId: ${s.sourceId}`);
    ids.add(s.sourceId);
    if (!DATA_TYPES.includes(s.dataType as DataType)) {
      errors.push(`${s.sourceId}: invalid dataType "${s.dataType}"`);
    }
    if (!COMPARABILITY_STATUSES.includes(s.comparabilityStatus as ComparabilityStatus)) {
      errors.push(`${s.sourceId}: invalid comparabilityStatus "${s.comparabilityStatus}"`);
    }
    if (!SOURCE_CATEGORIES.includes(s.category as SourceCategory)) {
      errors.push(`${s.sourceId}: invalid category "${s.category}"`);
    }
    if (!EVIDENCE_LEVELS.includes(s.evidenceLevel as EvidenceLevel)) {
      errors.push(`${s.sourceId}: invalid evidenceLevel "${s.evidenceLevel}"`);
    }
    if (!s.license) errors.push(`${s.sourceId}: missing license`);
    if (typeof s.programmaticAccess !== "boolean") {
      errors.push(`${s.sourceId}: programmaticAccess must be boolean`);
    }
    if (typeof s.startYear !== "number" || typeof s.endYear !== "number") {
      errors.push(`${s.sourceId}: startYear/endYear must be numbers`);
    } else if (s.startYear > s.endYear) {
      errors.push(`${s.sourceId}: startYear (${s.startYear}) > endYear (${s.endYear})`);
    }
    if (!Array.isArray(s.countries) || s.countries.length === 0) {
      errors.push(`${s.sourceId}: countries must be non-empty`);
    }
    // §五 processing pipeline must be present and all values in enum.
    if (!s.processingStatus) {
      errors.push(`${s.sourceId}: missing processingStatus`);
    } else {
      const levels: ProcessingStatus[] = [
        s.processingStatus.sourceDiscovered,
        s.processingStatus.downloadCompleted,
        s.processingStatus.rawDataPreserved,
        s.processingStatus.standardizationCompleted,
        s.processingStatus.anchorReproductionCompleted,
      ];
      for (const lv of levels) {
        if (!PROCESSING_STATUS.includes(lv as ProcessingStatus)) {
          errors.push(`${s.sourceId}: invalid processingStatus value "${lv}"`);
        }
      }
      // A source that was never downloaded cannot be standardized/reproduced.
      if (
        s.processingStatus.downloadCompleted !== "downloaded" &&
        (s.processingStatus.rawDataPreserved === "standardized" ||
          s.processingStatus.standardizationCompleted === "standardized" ||
          s.processingStatus.anchorReproductionCompleted === "reproduced")
      ) {
        errors.push(`${s.sourceId}: processingStatus inconsistent (not downloaded but standardized/reproduced)`);
      }
    }
    // §八 wage sources must declare representativeness and may NOT claim national.
    if (WAGE_CATEGORIES.includes(s.category as SourceCategory)) {
      if (!s.representativeness) {
        errors.push(`${s.sourceId}: wage source missing representativeness`);
      } else {
        if (typeof s.representativeness.isNationalRepresentative !== "boolean") {
          errors.push(`${s.sourceId}: representativeness.isNationalRepresentative must be boolean`);
        }
        // City / employee / formal-only coverage can NEVER be nationally representative.
        const r = s.representativeness;
        const cityOrEmployeeOnly =
          /city|urban|employee|formal/i.test(
            `${r.urbanRuralCoverage} ${r.employmentStatusCovered} ${r.formalInformalCoverage} ${r.populationCovered}`
          );
        if (cityOrEmployeeOnly && r.isNationalRepresentative === true) {
          errors.push(
            `${s.sourceId}: city/employee/formal-only wage source cannot be isNationalRepresentative=true`
          );
        }
      }
    }
  }
  // §三 source-count reconciliation: categoryCounts must sum to sources.length.
  const meta = file.meta || {};
  const declaredCount = meta.actualSourceCount;
  if (typeof declaredCount === "number" && declaredCount !== file.sources.length) {
    errors.push(`meta.actualSourceCount (${declaredCount}) != sources.length (${file.sources.length})`);
  }
  const cc = meta.categoryCounts;
  if (cc) {
    const sum = Object.values(cc).reduce((a, b) => a + (b as number), 0);
    if (sum !== file.sources.length) {
      errors.push(`meta.categoryCounts sum (${sum}) != sources.length (${file.sources.length})`);
    }
    const byCat: Record<string, number> = {};
    for (const s of file.sources) byCat[s.category] = (byCat[s.category] || 0) + 1;
    for (const [cat, n] of Object.entries(byCat)) {
      if (cc[cat] !== n) errors.push(`categoryCounts.${cat} (${cc[cat]}) != actual ${n}`);
    }
  }
  return { ok: errors.length === 0, errors };
}
