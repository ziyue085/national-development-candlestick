/**
 * Phase 17D.7 — 确定性导出工具（CSV / JSON / citation summary）。
 *
 * 原则：
 *  - 纯函数，可注入 timestamp/testClock；
 *  - 不包含 ranking/score/composite/绝对路径/token；
 *  - CSV 包含 metadata 表头行；
 *  - JSON 包含完整 metadata + data points。
 */

import type { MainlineSeries } from "../phase17d6/mainlineTypes";
import type { ComparisonSeries, ExportMetadata, TimeRange } from "./comparisonTypes";
import { DECADE_PRESETS } from "./comparisonTypes";
import { COMPARISON_COUNTRIES } from "./comparisonTypes";
import type { ComparisonCountry } from "./comparisonTypes";

/** 单国序列 → CSV（含 metadata 注释行） */
export function exportSingleCountryCSV(series: MainlineSeries, timeRange: TimeRange, timestamp?: string): string {
  const ts = timestamp ?? new Date().toISOString();
  const metaLines = [
    `# 国家发展真实主线 Pilot 导出`,
    `# 国家: ${series.countryName} (${series.countryCode})`,
    `# 指标: ${series.metricName} (${series.metricNameEn})`,
    `# 指标代码: ${series.seriesCode}`,
    `# 单位: ${series.unit}`,
    `# 来源: ${series.sourceName}`,
    `# 数据版本: ${series.vintage}`,
    `# 许可证: ${series.license}`,
    `# 选择范围: ${timeRange.startYear}-${timeRange.endYear}`,
    `# 缺失年份: ${series.missingYears.length === 0 ? "无" : series.missingYears.join(",")}`,
    `# 断点年份: ${series.breaks.length === 0 ? "无" : series.breaks.map((b) => b.year).join(",")}`,
    `# 导出时间: ${ts}`,
    `# 标签: 不含排名、不含综合评分、非官方指数`,
    `year,value,status`,
  ];

  const filtered = series.points.filter(
    (p) => p.year >= timeRange.startYear && p.year <= timeRange.endYear,
  );
  const rows: string[] = filtered.map((p) => {
    const val = p.value === null ? "" : String(p.value);
    const stat = p.value === null ? "missing" : p.status;
    return `${p.year},${val},${stat}`;
  });

  return [...metaLines, ...rows].join("\n") + "\n";
}

/** 单国序列 → JSON（含 metadata） */
export function exportSingleCountryJSON(series: MainlineSeries, timeRange: TimeRange, timestamp?: string): string {
  const ts = timestamp ?? new Date().toISOString();
  const filtered = series.points.filter(
    (p) => p.year >= timeRange.startYear && p.year <= timeRange.endYear,
  );
  return JSON.stringify(
    {
      metadata: {
        country: series.countryName,
        countryCode: series.countryCode,
        metricKey: series.metricKey,
        metricName: series.metricName,
        metricNameEn: series.metricNameEn,
        seriesCode: series.seriesCode,
        unit: series.unit,
        source: series.sourceName,
        vintage: series.vintage,
        license: series.license,
        selectedRange: { startYear: timeRange.startYear, endYear: timeRange.endYear },
        observedCount: filtered.filter((p) => p.value !== null).length,
        missingYears: series.missingYears,
        breaks: series.breaks,
        boundaryLabels: series.mandatoryLabels,
        exportTimestamp: ts,
      },
      data: filtered.map((p) => ({ year: p.year, value: p.value })),
    },
    null,
    2,
  ) + "\n";
}

/** 比较视图 → CSV（四国列 + metadata 注释行） */
export function exportComparisonCSV(series: ComparisonSeries, timeRange: TimeRange, timestamp?: string): string {
  const ts = timestamp ?? new Date().toISOString();
  const metaLines = [
    `# 跨国描述比较（实验）导出`,
    `# 指标: ${series.metricName} (${series.metricNameEn})`,
    `# 指标代码: ${series.seriesCode}`,
    `# 单位: ${series.unit}`,
    `# 来源: ${series.sourceName}`,
    `# 数据版本: ${series.vintage}`,
    `# 许可证: ${series.license}`,
    `# 范围: ${timeRange.startYear}-${timeRange.endYear}`,
    `# 国家顺序: CHN,USA,JPN,IND（固定，非排序）`,
    `# 导出时间: ${ts}`,
    `# 标签: 不排名、不评分、不标准化、四国固定顺序`,
    `year,CHN,USA,JPN,IND`,
  ];

  const filtered = series.points.filter(
    (p) => p.year >= timeRange.startYear && p.year <= timeRange.endYear,
  );
  const rows: string[] = filtered.map((p) => {
    const vals = COMPARISON_COUNTRIES.map((c) => {
      const v = p[c as ComparisonCountry];
      return v === null ? "" : String(v);
    });
    return [p.year, ...vals].join(",");
  });

  return [...metaLines, ...rows].join("\n") + "\n";
}

/** 比较视图 → JSON（含 metadata） */
export function exportComparisonJSON(series: ComparisonSeries, timeRange: TimeRange, timestamp?: string): string {
  const ts = timestamp ?? new Date().toISOString();
  const filtered = series.points.filter(
    (p) => p.year >= timeRange.startYear && p.year <= timeRange.endYear,
  );
  return JSON.stringify(
    {
      metadata: {
        metricKey: series.metricKey,
        metricName: series.metricName,
        metricNameEn: series.metricNameEn,
        seriesCode: series.seriesCode,
        unit: series.unit,
        source: series.sourceName,
        vintage: series.vintage,
        license: series.license,
        selectedRange: { startYear: timeRange.startYear, endYear: timeRange.endYear },
        countryOrder: ["CHN", "USA", "JPN", "IND"],
        boundaryLabels: [
          "CROSS_COUNTRY_DESCRIPTIVE_LAB",
          "NOT_RANKING",
          "NO_COMPOSITE",
          "FIXED_COUNTRY_ORDER",
          "RAW_VALUES_NO_NORMALIZATION",
        ],
        exportTimestamp: ts,
      },
      data: filtered.map((p) => ({
        year: p.year,
        CHN: p.CHN,
        USA: p.USA,
        JPN: p.JPN,
        IND: p.IND,
      })),
    },
    null,
    2,
  ) + "\n";
}

/** 来源引用摘要（citation summary） */
export function buildCitationSummary(series: ComparisonSeries | MainlineSeries, isComparison = false): string {
  const prefix = isComparison
    ? "跨国描述比较（实验）"
    : "国家发展真实主线 Pilot";
  return [
    `${prefix} 数据引用摘要`,
    `指标: ${series.metricName} (${series.seriesCode})`,
    `单位: ${series.unit}`,
    `来源: ${series.sourceName}`,
    `版本: ${series.vintage}`,
    `许可证: ${series.license}`,
    `项目边界: 非官方指数，不构成国家排名或综合评分，不含跨国因果结论。`,
    `引用格式: World Bank, World Development Indicators, ${series.seriesCode}, ${series.vintage}, CC BY 4.0.`,
  ].join("\n");
}

/** 十年预设（本地消费，避免硬编码） */
export { DECADE_PRESETS };
