/**
 * Phase 16 welfare-ratio / labor-days research formulas.
 *
 * RESEARCH ONLY. These formulas must NOT feed the formal scoring, OHLC,
 * K-line, or any NDRI total-score computation. They are documented as a
 * candidate "development realization" method pending reliable data.
 */

export const WELFARE_RATIO_USAGE =
  "research-only; must not enter formal scoring, OHLC, K-line, or NDRI total score";

export interface WelfareRatioInput {
  annualAvailableResources: number;
  annualBasketCost: number;
  dailyLaborIncome: number;
  workingDaysAssumed: number;
}

/** Welfare Ratio = annualAvailableResources / annualBasketCost. */
export function welfareRatio(input: WelfareRatioInput): number {
  if (input.annualBasketCost <= 0) throw new Error("annualBasketCost must be > 0");
  return input.annualAvailableResources / input.annualBasketCost;
}

/** Labor days required = annualBasketCost / dailyLaborIncome. */
export function laborDaysRequired(input: WelfareRatioInput): number {
  if (input.dailyLaborIncome <= 0) throw new Error("dailyLaborIncome must be > 0");
  return input.annualBasketCost / input.dailyLaborIncome;
}

/**
 * Guard: refuse to run if the wage sample is not representative of the
 * national ordinary person. Callers must assert representativeness before use.
 */
export function assertWageSampleRepresentative(isNationalRepresentative: boolean): void {
  if (!isNationalRepresentative) {
    throw new Error(
      "wage sample is not nationally representative (e.g. city/formal/employees only); welfare ratio must not be presented as a national living standard"
    );
  }
}
