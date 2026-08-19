/**
 * Phase 16 feasibility-result loader + guard rails.
 * Enforces: formal flags stay false, anchor reproduction stays false,
 * evidence-level policy forbids silent merge, comparability-by-type is complete,
 * indicator-level macro feasibility carries real WDI codes, source count
 * reconciles to 12, and commit has NOT been performed by the artifact itself.
 */
import { readFileSync } from "fs";
import { join } from "path";
import {
  COMPARABILITY_DATA_TYPES,
  FINAL_RATINGS,
  type FeasibilityResult,
  type FinalRating,
} from "./phase16Types";
import { loadSourceRegistry } from "./sourceRegistry";

const SOURCE_COMMIT = "1aac195a45c4bac0227166bfb9f32bcbc4aa4c3c";
const MUST_BE_FALSE = [
  "formalFrontendIntegrationCompleted",
  "formalCloseEligible",
  "formalScoreEligible",
  "formalRankingEligible",
  "ndriEligible",
  "welfareRatioReproductionCompleted",
  "laborDaysReproductionCompleted",
  "commitPerformed",
] as const;

const REQUIRED_WDI_INDICATORS = [
  "NY.GDP.PCAP.KD",
  "NY.GDP.PCAP.PP.KD",
  "NY.GDP.MKTP.KD.ZG",
  "NY.GDP.PCAP.KD.ZG",
];

function resultPath(): string {
  return join(process.cwd(), "data/phase16/results/historical-living-standard-feasibility.json");
}

export function loadFeasibility(): FeasibilityResult {
  return JSON.parse(readFileSync(resultPath(), "utf8")) as FeasibilityResult;
}

export function validateFeasibilityFormalFlags(): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  let f: FeasibilityResult;
  try {
    f = loadFeasibility();
  } catch (e) {
    return { ok: false, errors: [`cannot read feasibility result: ${(e as Error).message}`] };
  }
  const rec = f as unknown as Record<string, unknown>;
  for (const k of MUST_BE_FALSE) {
    if (rec[k] !== false) {
      errors.push(`${k} must be false, got ${rec[k]}`);
    }
  }
  if (!FINAL_RATINGS.includes(f.finalRating as FinalRating)) {
    errors.push(`invalid finalRating "${f.finalRating}"`);
  }
  if (f.sourceCommit !== SOURCE_COMMIT) {
    errors.push(`sourceCommit mismatch: expected ${SOURCE_COMMIT}, got ${f.sourceCommit}`);
  }
  if (!Array.isArray(f.countries) || f.countries.length !== 4) {
    errors.push(`countries must be exactly 4, got ${Array.isArray(f.countries) ? f.countries.length : "non-array"}`);
  }
  const registrySize = loadSourceRegistry().sources.length;
  if (f.sourceCount !== registrySize) {
    errors.push(`sourceCount (${f.sourceCount}) != registry size (${registrySize})`);
  }
  if (f.sourceCount !== 12) {
    errors.push(`sourceCount must reconcile to 12, got ${f.sourceCount}`);
  }
  if (typeof f.sourceCountReconciled !== "boolean" || f.sourceCountReconciled !== true) {
    errors.push("sourceCountReconciled must be true");
  }
  const cc = f.categoryCounts as Record<string, number> | undefined;
  if (!cc || Object.values(cc).reduce((a, b) => a + (b as number), 0) !== 12) {
    errors.push("categoryCounts must sum to 12");
  }
  // §六 anchor windows
  for (const [win, aw] of Object.entries(f.anchorFeasibility)) {
    if (aw.reproductionCompleted !== false) errors.push(`anchorFeasibility.${win}.reproductionCompleted must be false`);
    if (aw.welfareRatioAvailable !== false) errors.push(`anchorFeasibility.${win}.welfareRatioAvailable must be false`);
    if (aw.laborDaysRequiredAvailable !== false) errors.push(`anchorFeasibility.${win}.laborDaysRequiredAvailable must be false`);
    if (aw.crossCountryComparable !== false) errors.push(`anchorFeasibility.${win}.crossCountryComparable must be false`);
    if (aw.methodFeasibility !== true) errors.push(`anchorFeasibility.${win}.methodFeasibility must be true`);
  }
  for (const [y, v] of Object.entries(f.anchorYearsReproduced)) {
    if (v !== false) errors.push(`anchorYearsReproduced.${y} must be false`);
  }
  // §七 evidence-level policy
  if (f.evidenceLevelPolicy.silentMergeAllowed !== false) errors.push("evidenceLevelPolicy.silentMergeAllowed must be false");
  if (f.evidenceLevelPolicy.silentAverageAllowed !== false) errors.push("evidenceLevelPolicy.silentAverageAllowed must be false");
  if (f.evidenceLevelPolicy.overlapComparisonRequired !== true) errors.push("evidenceLevelPolicy.overlapComparisonRequired must be true");
  // §九 comparability-by-type completeness
  for (const key of ["crossCountryComparabilityByDataType", "withinCountryComparabilityByDataType"] as const) {
    const obj = f[key] as Record<string, { grade: string }> | undefined;
    if (!obj) {
      errors.push(`${key} missing`);
      continue;
    }
    for (const dt of COMPARABILITY_DATA_TYPES) {
      if (!obj[dt]) errors.push(`${key}.${dt} missing`);
    }
  }
  // §十 pairing contract
  if (f.wageBasketPairingContractCompleted !== true) errors.push("wageBasketPairingContractCompleted must be true");
  // §四 real WDI indicator coverage
  const ind = f.indicatorLevelMacroFeasibility?.indicators ?? [];
  const codes = new Set(ind.map((i: { indicatorCode: string }) => i.indicatorCode));
  for (const c of REQUIRED_WDI_INDICATORS) {
    if (!codes.has(c)) errors.push(`indicatorLevelMacroFeasibility missing real WDI code ${c}`);
  }
  for (const i of ind) {
    for (const country of ["CHN", "USA", "JPN", "IND"]) {
      const cv = (i.countries as Record<string, { actualFirstValidYear: number | null; actualLastValidYear: number | null; recordCount: number }>)[country];
      if (!cv) { errors.push(`${i.indicatorCode}.${country} missing coverage`); continue; }
      if (cv.actualFirstValidYear == null || cv.actualLastValidYear == null) {
        errors.push(`${i.indicatorCode}.${country} has null coverage bounds`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}
