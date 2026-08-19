/**
 * Phase 9B.1 — 标准化数据构建（§九 + §十 + §十一）。
 *
 * 输入：SDMX 解析后的观测 + 固定契约 + 获取元数据。
 * 输出：每国每年一条标准化记录（4×24=96）。
 * 约束：
 * - IMF 值不改写、不插值、不平均；
 * - 只有 NGDP_RPCH、只有年度频率、年份严格 2000-2023；
 * - 每条记录链接 rawSha256；
 * - 印度 timeBasis=fiscalYear、禁止同名年份直接比较、保留 24 条；
 * - 状态分类默认 historicalOrEstimateUnknown（Table G 未获，不声称 actual）；
 * - DERIVATION_TYPE 保留原始 / null，不从 null 推断状态。
 */
import type { ImfWeoRequestSpec, ImfWeoStandardizedRecord, RetrievalMode } from "./imfWeoTypes";
import type { ParsedImfObservation } from "./sdmxParser";

const SCHEMA_VERSION = "1.0.0";

const STATUS_EVIDENCE =
  "forecast window excluded by selected edition and year range; latest actual boundary not independently verified";

const FISCAL_COUNTRIES = new Set(["IND"]);

/** 印度财政年说明：WEO 2023 = FY2023/24（§十）。 */
const IND_YEAR_LABEL_MEANING = "WEO 2023 = FY2023/24";

export interface StandardizeContext {
  spec: ImfWeoRequestSpec;
  rawSha256: string;
  retrievedAt: string;
  retrievalMode: RetrievalMode;
  /** DERIVATION_TYPE 原始代码（API 未返回时为 null） */
  derivationTypeRaw: string | null;
}

/**
 * 构建标准化记录集。会校验：国家集合、指标、频率、年份范围。
 */
export function buildStandardizedRecords(
  parsed: ParsedImfObservation[],
  ctx: StandardizeContext
): ImfWeoStandardizedRecord[] {
  const { spec, rawSha256, retrievedAt, retrievalMode, derivationTypeRaw } = ctx;
  const expectedCountries = new Set<string>(spec.countries);
  const records: ImfWeoStandardizedRecord[] = [];

  for (const o of parsed) {
    // 过滤：仅保留契约内国家 / 指标 / 频率 / 年份
    if (!expectedCountries.has(o.country)) continue;
    if (o.indicator !== spec.indicator) continue;
    if (o.frequency !== spec.frequency) continue;
    const y = parseInt(o.year, 10);
    if (Number.isNaN(y) || y < spec.yearStart || y > spec.yearEnd) continue;

    const isFiscal = FISCAL_COUNTRIES.has(o.country);

    const record: ImfWeoStandardizedRecord = {
      schemaVersion: SCHEMA_VERSION,
      sourceId: spec.sourceId,
      distributionSource: spec.distributionSource,
      compilationSource:
        retrievalMode === "immutableEditionSpecific"
          ? "IMF WEO April 2026 Entire Dataset (bulk download)"
          : "IMF.RES:WEO SDMX 3.0 (edition-guarded)",
      upstreamOriginStatus: "official",
      sharedUpstreamOrigin: false,
      edition: spec.selectedEdition,
      publicationDate: spec.expectedPublicationDate,
      structureVersion: spec.structureVersion,
      sourceIndicatorCode: spec.indicator,
      canonicalIndicatorId: "gdpGrowth",
      country: o.country,
      sourceCountryCode: o.country,
      yearLabel: o.year,
      periodStartMonth: isFiscal ? 4 : 1,
      periodEndMonth: isFiscal ? 3 : 12,
      timeBasis: isFiscal ? "fiscalYear" : "calendarYear",
      value: o.value, // IMF 值不改写、不插值；null 表示缺失（§十三 缺失计数）
      unit: "percent",
      frequency: "annual",
      derivationTypeRaw,
      statusClassification: "historicalOrEstimateUnknown",
      statusEvidence: STATUS_EVIDENCE,
      rawSha256,
      retrievedAt,
      directSameLabelYearComparisonAllowed: !isFiscal,
    };

    if (isFiscal) {
      record.yearLabelMeaning = IND_YEAR_LABEL_MEANING;
      record.exclusionReason = "fiscalYearAlignment";
    }

    records.push(record);
  }

  return records;
}

/**
 * 校验标准化记录集完整性（§十三）：
 * - 理论 96，实际 96；
 * - 四国各 24；
 * - 缺失 0 / 重复(country-year) 0 / 非数值 0；
 * - 仅 NGDP_RPCH、仅 annual、年份 2000-2023。
 * 返回校验报告；不通过抛出异常（调用方决定 fail 或 warn）。
 */
export interface StandardizeValidation {
  theoretical: number;
  actual: number;
  perCountry: Record<string, number>;
  missing: number;
  duplicateCountryYear: number;
  nonNumeric: number;
  onlyNgrpRpch: boolean;
  onlyAnnual: boolean;
  yearRangeStrict: boolean;
  ok: boolean;
}

export function validateStandardizedRecords(
  records: ImfWeoStandardizedRecord[],
  spec: ImfWeoRequestSpec
): StandardizeValidation {
  const perCountry: Record<string, number> = {};
  for (const c of spec.countries) perCountry[c] = 0;
  let missing = 0;
  let nonNumeric = 0;
  const seen = new Set<string>();
  let duplicateCountryYear = 0;
  let onlyNgrpRpch = true;
  let onlyAnnual = true;
  let yearRangeStrict = true;
  const minY = spec.yearStart;
  const maxY = spec.yearEnd;

  for (const r of records) {
    if (r.sourceIndicatorCode !== "NGDP_RPCH") onlyNgrpRpch = false;
    if (r.frequency !== "annual") onlyAnnual = false;
    const y = parseInt(r.yearLabel, 10);
    if (Number.isNaN(y) || y < minY || y > maxY) yearRangeStrict = false;
    if (r.value === null) missing++;
    else if (typeof r.value !== "number" || Number.isNaN(r.value)) nonNumeric++;
    const key = `${r.country}|${r.yearLabel}`;
    if (seen.has(key)) duplicateCountryYear++;
    else {
      seen.add(key);
      perCountry[r.country] = (perCountry[r.country] ?? 0) + 1;
    }
  }

  const theoretical = spec.countries.length * (maxY - minY + 1);
  const actual = records.length;
  const ok =
    actual === theoretical &&
    spec.countries.every((c) => perCountry[c] === maxY - minY + 1) &&
    missing === 0 &&
    duplicateCountryYear === 0 &&
    nonNumeric === 0 &&
    onlyNgrpRpch &&
    onlyAnnual &&
    yearRangeStrict;

  return {
    theoretical,
    actual,
    perCountry,
    missing,
    duplicateCountryYear,
    nonNumeric,
    onlyNgrpRpch,
    onlyAnnual,
    yearRangeStrict,
    ok,
  };
}
