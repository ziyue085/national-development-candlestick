/**
 * Phase 17A — 骨干构建编排（§十三-§廿二）。
 *
 * 流程：
 *  1. 逐指标真实抓取（wdiFetch）→ 落仓库外 write-once raw + 库内 manifest；
 *  2. 汇总标准化记录（staged）；
 *  3. 覆盖审计矩阵（country×indicator）；
 *  4. fullAvailableRange + 4 类 commonComparableRanges；
 *  5. 可比性分级（within/cross-country/cross-indicator）；
 *  6. 边界与禁区标志（WDI/Maddison、主权实体、无 NDRI）；
 *  7. 组装结果 JSON。
 *
 * 严格不插值、不填充、不拼接；断点未知则留 null（绝不编造年份）。
 */

import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fetchIndicator } from "./wdiFetch";
import { PHASE17A_COUNTRIES, PHASE17A_INDICATORS, MACRO_INDICATORS, OUTCOME_INDICATORS } from "./indicators";
import type {
  BackboneRecord,
  CoverageEntry,
  YearRange,
  ComparabilityGrade,
  Phase17aManifest,
  LongRunBackboneResult,
  ContinuityStatus,
} from "./phase17aTypes";

const SOURCE_ID = "WORLD_BANK_WDI";
const SOURCE_NAME = "World Bank World Development Indicators";
const SOURCE_LICENSE = "CC BY 4.0";
const ARTIFACT_ID = "phase17a-long-run-macro-human-outcome-backbone";

export interface BuildOptions {
  retrievedAt: string;
  startYear: number;
  endYear: number;
  rawCacheDir: string;
  outDir: string;
  writeArtifacts?: boolean;
}

function validYearSet(records: BackboneRecord[], countryCode: string, indicatorCode: string): Set<number> {
  return new Set(
    records
      .filter((r) => r.countryCode === countryCode && r.indicatorCode === indicatorCode && !r.isMissing)
      .map((r) => r.year)
  );
}

function intersection(sets: Array<Set<number>>): Set<number> {
  if (sets.length === 0) return new Set();
  let acc = new Set(sets[0]);
  for (let i = 1; i < sets.length; i++) {
    acc = new Set([...acc].filter((y) => sets[i].has(y)));
  }
  return acc;
}

function rangeOf(set: Set<number>): YearRange {
  if (set.size === 0) return { startYear: 0, endYear: 0 };
  const arr = [...set];
  return { startYear: Math.min(...arr), endYear: Math.max(...arr) };
}

function buildCoverage(
  records: BackboneRecord[],
  countries: typeof PHASE17A_COUNTRIES,
  indicators: typeof PHASE17A_INDICATORS
): CoverageEntry[] {
  const out: CoverageEntry[] = [];
  for (const c of countries) {
    for (const ind of indicators) {
      const pair = records.filter((r) => r.countryCode === c.countryCode && r.indicatorCode === ind.indicatorCode);
      const valid = pair.filter((r) => !r.isMissing);
      const validYears = valid.map((r) => r.year).sort((a, b) => a - b);
      const firstValid = validYears.length ? validYears[0] : null;
      const lastValid = validYears.length ? validYears[validYears.length - 1] : null;
      const nullCount = pair.filter((r) => r.isMissing).length;
      const nonNumericCount = pair.filter((r) => r.value !== null && typeof r.value !== "number").length;
      const seen = new Set<string>();
      let duplicateCount = 0;
      for (const r of pair) {
        const k = `${r.countryCode}|${r.year}`;
        if (seen.has(k)) duplicateCount++;
        else seen.add(k);
      }
      // 覆盖跨度 = 原始响应中实际出现的年范围（含 value=null 的前导/中间缺失年），
      // 不只用有效年范围，否则会漏算前导 null（如 PPP 1960-1989、CHN 婴儿死亡率 1960-1968）。
      const presentYears = pair.map((r) => r.year).sort((a, b) => a - b);
      const spanStart = presentYears.length ? presentYears[0] : null;
      const spanEnd = presentYears.length ? presentYears[presentYears.length - 1] : null;
      let expectedYearCount = 0;
      let missingYears: number[] = [];
      let continuityStatus: ContinuityStatus = "unknown";
      if (spanStart !== null && spanEnd !== null) {
        expectedYearCount = spanEnd - spanStart + 1;
        const byYear = new Map<number, BackboneRecord>();
        for (const r of pair) byYear.set(r.year, r);
        missingYears = [];
        for (let y = spanStart; y <= spanEnd; y++) {
          const rec = byYear.get(y);
          if (!rec || rec.isMissing) missingYears.push(y);
        }
        continuityStatus = missingYears.length === 0 ? "continuous" : "gap";
      }
      out.push({
        countryCode: c.countryCode,
        indicatorCode: ind.indicatorCode,
        group: ind.group,
        actualFirstValidYear: firstValid,
        actualLastValidYear: lastValid,
        recordCount: valid.length,
        expectedYearCount,
        missingYearCount: missingYears.length,
        missingYears,
        duplicateCount,
        nonNumericCount,
        nullCount,
        continuityStatus,
        seriesBreakDetected: "unknown",
      });
    }
  }
  return out;
}

function buildRanges(
  records: BackboneRecord[],
  countries: typeof PHASE17A_COUNTRIES,
  indicators: typeof PHASE17A_INDICATORS
): {
  fullAvailableRangeByCountry: Record<string, YearRange>;
  commonComparableRangeByCountry: Record<string, YearRange>;
  commonComparableRanges: LongRunBackboneResult["commonComparableRanges"];
} {
  const fullAvailableRangeByCountry: Record<string, YearRange> = {};
  const commonComparableRangeByCountry: Record<string, YearRange> = {};
  const macro4ByCountry: Record<string, YearRange> = {};
  const outcome2ByCountry: Record<string, YearRange> = {};

  for (const c of countries) {
    const cc = c.countryCode;
    const firsts = indicators
      .map((i) => rangeOf(validYearSet(records, cc, i.indicatorCode)).startYear)
      .filter((y) => y > 0);
    const lasts = indicators
      .map((i) => rangeOf(validYearSet(records, cc, i.indicatorCode)).endYear)
      .filter((y) => y > 0);
    fullAvailableRangeByCountry[cc] = {
      startYear: firsts.length ? Math.min(...firsts) : 0,
      endYear: lasts.length ? Math.max(...lasts) : 0,
    };
    const sixInter = intersection(indicators.map((i) => validYearSet(records, cc, i.indicatorCode)));
    commonComparableRangeByCountry[cc] = rangeOf(sixInter);
    macro4ByCountry[cc] = rangeOf(intersection(MACRO_INDICATORS.map((ic) => validYearSet(records, cc, ic))));
    outcome2ByCountry[cc] = rangeOf(intersection(OUTCOME_INDICATORS.map((ic) => validYearSet(records, cc, ic))));
  }

  const macro4All = intersection(
    countries.flatMap((c) => MACRO_INDICATORS.map((ic) => validYearSet(records, c.countryCode, ic)))
  );
  const outcome2All = intersection(
    countries.flatMap((c) => OUTCOME_INDICATORS.map((ic) => validYearSet(records, c.countryCode, ic)))
  );
  const sixAll = intersection(
    countries.flatMap((c) => indicators.map((i) => validYearSet(records, c.countryCode, i.indicatorCode)))
  );

  return {
    fullAvailableRangeByCountry,
    commonComparableRangeByCountry,
    commonComparableRanges: {
      macro4ByCountry,
      macro4AllCountries: rangeOf(macro4All),
      outcome2ByCountry,
      outcome2AllCountries: rangeOf(outcome2All),
      sixIndicatorByCountry: commonComparableRangeByCountry,
      sixIndicatorAllCountries: rangeOf(sixAll),
    },
  };
}

function buildComparability(
  countries: typeof PHASE17A_COUNTRIES,
  indicators: typeof PHASE17A_INDICATORS
): LongRunBackboneResult["comparability"] {
  const withinCountry: ComparabilityGrade[] = countries.map((c) => ({
    dimension: "withinCountry",
    key: c.countryCode,
    status: "conditionallyComparable",
    notes: [
      "同国 6 指标共存但未做拼接/对齐：市场价人均GDP(NY.GDP.PCAP.KD)与PPP人均GDP(NY.GDP.PCAP.PP.KD)口径不同，不可直接相加；",
      "水平值($)与增长率(%)为不同量纲，不混用；生活结果(预期寿命/婴儿死亡率)与宏观指标为不同维度。",
    ],
  }));

  const crossCountry: ComparabilityGrade[] = indicators.map((ind) => ({
    dimension: "crossCountry",
    key: ind.indicatorCode,
    status: ind.crossCountryComparability,
    notes:
      ind.group === "outcome"
        ? [
            "指标定义高度标准化，适合跨国描述性比较；",
            "但国家登记质量、历史回溯、模型估算比例和数据修订方法可能不同，不宣称完全同质可比。",
          ]
        : [
            "各国国民账户基年/口径不同（如价格基年 2010 vs 2015），历史年份常随修订变化；",
            "市场价与PPP系列分别比较，不做静默平均。",
          ],
  }));

  const crossIndicator: ComparabilityGrade[] = [];
  for (let a = 0; a < indicators.length; a++) {
    for (let b = a + 1; b < indicators.length; b++) {
      const ia = indicators[a];
      const ib = indicators[b];
      let status: ComparabilityGrade["status"] = "conditionallyComparable";
      let notes: string[] = [];
      if (ia.indicatorCode === "NY.GDP.PCAP.KD" && ib.indicatorCode === "NY.GDP.PCAP.PP.KD") {
        status = "notDirectlyComparable";
        notes = ["市场价 vs PPP：不同估价方法，不可直接比较或平均。"];
      } else if (ia.indicatorCode === "NY.GDP.MKTP.KD.ZG" && ib.indicatorCode === "NY.GDP.PCAP.KD.ZG") {
        status = "limitedComparability";
        notes = ["同为增长率%但口径不同（总量 vs 人均），分母差异导致不可直接替换。"];
      } else if (ia.group === "macro" && ib.group === "macro") {
        status = "notDirectlyComparable";
        notes = ["水平值($)与增长率(%)量纲不同，不直接可比。"];
      } else {
        status = "notDirectlyComparable";
        notes = ["宏观指标与生活结果指标为不同维度，仅做并列展示，不做因果推断。"];
      }
      crossIndicator.push({ dimension: "crossIndicator", key: `${ia.indicatorCode}__${ib.indicatorCode}`, status, notes });
    }
  }

  return { withinCountry, crossCountry, crossIndicator };
}

export interface BuildOutput {
  result: LongRunBackboneResult;
  records: BackboneRecord[];
  manifests: Phase17aManifest[];
}

export async function buildBackbone(opts: BuildOptions): Promise<BuildOutput> {
  const { retrievedAt, startYear, endYear, rawCacheDir, outDir, writeArtifacts = true } = opts;
  const countries = PHASE17A_COUNTRIES;
  const indicators = PHASE17A_INDICATORS;

  const manifests: Phase17aManifest[] = [];
  let allRecords: BackboneRecord[] = [];
  const manifestRefs: string[] = [];

  for (const spec of indicators) {
    const fr = await fetchIndicator({ spec, countries, startYear, endYear, retrievedAt, rawCacheDir });
    allRecords = allRecords.concat(fr.records);
    const manifest: Phase17aManifest = {
      indicatorCode: fr.indicatorCode,
      retrievedAt: fr.retrievedAt,
      sourceId: SOURCE_ID,
      requestUrl: fr.requestUrl,
      requestParams: fr.requestParams,
      httpStatus: fr.httpStatus,
      responseHeaders: fr.responseHeaders,
      rawCachePath: fr.rawCachePath,
      responseSha256: fr.responseSha256,
      expectedTotal: fr.expectedTotal,
      parsedTotal: fr.parsedTotal,
      duplicateCount: fr.duplicateCount,
      recordCount: fr.recordCount,
      byteSize: fr.byteSize,
      fetchedAt: new Date().toISOString(),
    };
    manifests.push(manifest);
    manifestRefs.push(`data/phase17a/manifests/${fr.indicatorCode}__${retrievedAt}.json`);
  }

  const coverageMatrix = buildCoverage(allRecords, countries, indicators);
  const { fullAvailableRangeByCountry, commonComparableRangeByCountry, commonComparableRanges } = buildRanges(
    allRecords,
    countries,
    indicators
  );
  const comparability = buildComparability(countries, indicators);

  const limitations: string[] = [];
  const unregistered = indicators.filter((i) => !i.phase8RegistryMatch).map((i) => i.indicatorCode);
  if (unregistered.length) {
    limitations.push(`以下指标不在 Phase 8 指标注册表（局部定义，不回写冻结注册表）：${unregistered.join(", ")}。`);
  }
  const gappy = coverageMatrix.filter((c) => c.continuityStatus === "gap");
  if (gappy.length) {
    limitations.push(`${gappy.length} 个 (国家×指标) 组合存在年内缺口（未填充）。`);
  }
  const ppp = coverageMatrix.filter(
    (c) => c.indicatorCode === "NY.GDP.PCAP.PP.KD" && c.actualFirstValidYear !== null && c.actualFirstValidYear > 1960
  );
  if (ppp.length) {
    limitations.push("PPP 人均GDP(NY.GDP.PCAP.PP.KD) WDI 覆盖约自 1990 起，1960-1989 缺失（未填充）。");
  }
  limitations.push("seriesBreak 未做独立检测（breakDetected=unknown），未编造断点年份。");
  limitations.push("Maddison/历史重建数据未集成（silentMergeAllowed=false）。");

  const anyEmpty = coverageMatrix.some((c) => c.recordCount === 0);
  const rating: LongRunBackboneResult["gate"]["rating"] = anyEmpty ? "INCOMPLETE" : "PASS_WITH_LIMITATIONS";

  const result: LongRunBackboneResult = {
    artifactId: ARTIFACT_ID,
    phase: "17A",
    phaseName: "长期宏观与生活结果年度骨干",
    generatedAt: new Date().toISOString(),
    retrievedAt,
    source: {
      sourceId: SOURCE_ID,
      sourceName: SOURCE_NAME,
      license: SOURCE_LICENSE,
      vintageNote: `抓取日 ${retrievedAt}；WDI 响应 etag/last-modified 见各 manifest.responseHeaders，历史年份随新基准修订须保留 vintage。`,
    },
    countries,
    indicators,
    yearRangeRequested: { startYear, endYear },
    requestManifestRefs: manifestRefs,
    recordCount: allRecords.filter((r) => !r.isMissing).length,
    fullAvailableRangeByCountry,
    commonComparableRangeByCountry,
    commonComparableRanges,
    coverageMatrix,
    comparability,
    boundaries: {
      wdiMaddison: {
        maddisonIntegrated: false,
        silentMergeAllowed: false,
        silentAverageAllowed: false,
        overlapComparisonRequired: true,
        wdiEvidenceLevel: "modern",
        maddisonEvidenceLevel: "historicalReconstruction",
      },
      sovereign: {
        sovereignEntityBoundaryRespected: true,
        historicalEntityReconstruction: false,
        codesUsed: countries.map((c) => c.countryCode),
      },
    },
    noNdr: {
      ndriEligible: false,
      ndriFoundationPotential: "improved",
      noScore: true,
      noRanking: true,
      noOhcl: true,
      causalClaims: false,
    },
    fidelity: {
      noInterpolation: true,
      noFill: true,
      noSplice: true,
      realApiCalls: true,
      rawCacheOutsideRepo: true,
    },
    // 骨干完成状态拆分（§三）：现代 WDI 段完成，更早历史重建未完成。
    longRunWdiBackboneCompleted: true,
    fullHistoricalBackboneCompleted: false,
    historicalBackboneCompleted: false,
    gate: { rating, limitations },
  };

  if (writeArtifacts) {
    mkdirSync(join(outDir, "requests"), { recursive: true });
    mkdirSync(join(outDir, "manifests"), { recursive: true });
    mkdirSync(join(outDir, "staged"), { recursive: true });
    mkdirSync(join(outDir, "results"), { recursive: true });

    writeFileSync(
      join(outDir, "requests", "backbone-request.json"),
      JSON.stringify(
        {
          artifactId: ARTIFACT_ID,
          retrievedAt,
          sourceId: SOURCE_ID,
          countries: countries.map((c) => c.countryCode),
          indicators: indicators.map((i) => i.indicatorCode),
          yearRange: { startYear, endYear },
          rawCacheDir,
          note: "仅这 6 个 WDI 指标；真实 API 调用；原始响应 write-once 落仓库外缓存。",
        },
        null,
        2
      )
    );

    for (const m of manifests) {
      writeFileSync(join(outDir, "manifests", `${m.indicatorCode}__${retrievedAt}.json`), JSON.stringify(m, null, 2));
    }

    writeFileSync(
      join(outDir, "staged", "backbone-normalized-records.json"),
      JSON.stringify(
        {
          artifactId: ARTIFACT_ID,
          retrievedAt,
          recordCount: allRecords.length,
          validRecordCount: allRecords.filter((r) => !r.isMissing).length,
          records: allRecords,
        },
        null,
        2
      )
    );

    writeFileSync(
      join(outDir, "results", "long-run-macro-human-outcome-backbone.json"),
      JSON.stringify(result, null, 2)
    );
  }

  return { result, records: allRecords, manifests };
}
