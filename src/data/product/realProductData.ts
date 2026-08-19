/**
 * 只读产品数据投影层（Frontend Product Preview V1）。
 *
 * 唯一数据源：src/data/real/realDataset.json（realPilot，World Bank WDI 官方接口真实抓取）。
 * 本文件只“读取并投影”为 UI 结构，不修改、不重算、不补零、不插值、不 forward/backward fill。
 * 任何数值与 realDataset.json 中的 curated 观测逐字一致（adapter identity 测试即验证此点）。
 *
 * 绝不引入 composite / NDRI / 综合评分 / 排名；产品层只呈现真实观测序列。
 */

import realRaw from "../real/realDataset.json";
import { SOURCE_REGISTRY_MAP } from "../real/sourceRegistry";
import type {
  ProductBreak,
  ProductChange,
  ProductCountry,
  ProductIndicator,
  ProductLatest,
  ProductMetricGroup,
  ProductObservationStatus,
  ProductProvenance,
  ProductSeriesPoint,
  ProductValueFormat,
} from "./types";

/* ---------- 原始结构（仅读取需要字段） ---------- */

interface RawCuratedLeaf {
  indicatorId: string;
  countryCode: string;
  year: number;
  value: number | null;
  status: string;
  sourceId: string;
  vintage: string;
  qualityFlags: string[];
}

interface RawSourceMeta {
  indicatorId: string;
  displayNameZh: string;
  displayNameEn: string;
  unit: string;
  direction: string;
  sourceId: string;
  sourceName: string;
  seriesCode: string;
  vintage: string;
  url: string | null;
  license: string | null;
  snapshotHash: string | null;
  requestUrl: string | null;
}

interface RawBreak {
  indicatorId: string;
  countryCode: string;
  year: number;
  type: string;
  description: string;
  source: string;
}

interface RawRealDataset {
  datasetMode: string;
  generatedAt: string;
  vintage: string;
  pilotCountries: { code: string; nameZh?: string; nameEn?: string }[];
  sources: Record<string, RawSourceMeta>;
  curated: Record<string, Record<string, Record<string, RawCuratedLeaf>>>;
  breaks: RawBreak[];
}

const RAW = realRaw as unknown as RawRealDataset;

export const REAL_DATASET_MODE = RAW.datasetMode; // "realPilot"
export const REAL_DATASET_VINTAGE = RAW.vintage;
export const REAL_DATASET_GENERATED_AT = RAW.generatedAt;
export const REAL_DATA_SOURCE = "World Bank World Development Indicators (WDI)";

/** 数据可用年份范围（来自真实抓取，不臆造更早年份） */
export const DATA_MIN_YEAR = 2000;
export const DATA_MAX_YEAR = 2023;

/* ---------- 指标分组 / 展示元数据（UI 文案，非数值权威） ---------- */

const GROUP_MAP: Record<string, ProductMetricGroup> = {
  gdpPerCapita: "economy",
  gdpGrowth: "economy",
  industryShare: "economy",
  lifeExpectancy: "health",
  infantMortality: "health",
  fertilityRate: "population",
};

const FORMAT_MAP: Record<string, ProductValueFormat> = {
  gdpPerCapita: "currency",
  gdpGrowth: "percent",
  industryShare: "percent",
  lifeExpectancy: "number",
  infantMortality: "number",
  fertilityRate: "number",
};

const DESC_MAP: Record<string, string> = {
  gdpPerCapita:
    "人均实际 GDP（2015 年不变价美元）。衡量长期生活水平与生产率，是发展研究最基础的尺度之一。",
  gdpGrowth: "GDP 年增长率（%）。反映经济扩张速度；高≠全民受益，低≠全面恶化。",
  industryShare: "工业增加值占 GDP 比重（%）。反映产业结构从农业向工业/服务业演进的过程。",
  lifeExpectancy: "出生时预期寿命（岁）。健康与发展的核心综合结果指标，越高越好。",
  infantMortality: "每千名活产婴儿死亡数。越低越好；是卫生系统与福祉的敏感指标。",
  fertilityRate: "每名妇女终身平均生育数。人口结构转变的关键指标。",
};

const SHORT_MAP: Record<string, string> = {
  gdpPerCapita: "人均GDP",
  gdpGrowth: "GDP增速",
  industryShare: "工业占比",
  lifeExpectancy: "预期寿命",
  infantMortality: "婴儿死亡率",
  fertilityRate: "生育率",
};

/**
 * 产品层可见的真实指标集合（与 realDataset.curated 完全一致，不加任何模拟指标）。
 * 顺序即指标选择器中的展示顺序。
 */
export const PRODUCT_INDICATORS: ProductIndicator[] = Object.keys(RAW.curated)
  .map((id): ProductIndicator | null => {
    const meta = RAW.sources[id];
    if (!meta) return null;
    return {
      id,
      nameZh: meta.displayNameZh,
      nameEn: meta.displayNameEn,
      shortZh: SHORT_MAP[id] ?? meta.displayNameZh,
      unit: meta.unit,
      group: GROUP_MAP[id] ?? "economy",
      direction: (meta.direction as ProductIndicator["direction"]) ?? "neutral",
      format: FORMAT_MAP[id] ?? "number",
      description: DESC_MAP[id] ?? "",
      sourceId: meta.sourceId,
      sourceName: meta.sourceName,
      seriesCode: meta.seriesCode,
    };
  })
  .filter((x): x is ProductIndicator => x !== null);

export const PRODUCT_INDICATOR_MAP: Record<string, ProductIndicator> = Object.fromEntries(
  PRODUCT_INDICATORS.map((i) => [i.id, i])
);

/** 产品层可见国家集合：仅 realDataset 真实覆盖的 4 国，绝不混入模拟国家实体。 */
export const PRODUCT_COUNTRIES: ProductCountry[] = RAW.pilotCountries.map((c) => ({
  code: c.code,
  nameZh: c.nameZh ?? c.code,
  nameEn: c.nameEn ?? c.code,
}));

export const PRODUCT_COUNTRY_MAP: Record<string, ProductCountry> = Object.fromEntries(
  PRODUCT_COUNTRIES.map((c) => [c.code, c])
);

export const ALLOWED_PRODUCT_COUNTRY_CODES = PRODUCT_COUNTRIES.map((c) => c.code);

export const MAX_COMPARE_COUNTRIES = 4;

/* ---------- 核心读取函数（投影，不改数值） ---------- */

function metaStatus(leaf: RawCuratedLeaf | undefined): ProductObservationStatus {
  if (!leaf) return "missing";
  return (leaf.status as ProductObservationStatus) ?? "missing";
}

/**
 * 取某指标某国的年度序列。范围默认为完整真实数据年（2000–2023）。
 * 某年无观测 → value=null, status="missing"（主图断开，绝不补 0 / 插值）。
 */
export function getSeries(
  indicatorId: string,
  countryCode: string,
  startYear: number = DATA_MIN_YEAR,
  endYear: number = DATA_MAX_YEAR
): ProductSeriesPoint[] {
  const ind = RAW.curated[indicatorId];
  const byCountry = ind?.[countryCode];
  const meta = RAW.sources[indicatorId];
  const out: ProductSeriesPoint[] = [];
  for (let y = startYear; y <= endYear; y++) {
    const leaf = byCountry?.[String(y)];
    if (leaf && leaf.value !== null && leaf.value !== undefined) {
      out.push({
        year: y,
        value: leaf.value,
        status: (leaf.status as ProductObservationStatus) ?? "missing",
        sourceId: leaf.sourceId,
        vintage: leaf.vintage,
        qualityFlags: leaf.qualityFlags ?? [],
      });
    } else {
      out.push({
        year: y,
        value: null,
        status: "missing",
        sourceId: meta?.sourceId ?? "",
        vintage: meta?.vintage ?? "",
        qualityFlags: [],
      });
    }
  }
  return out;
}

/** 最新可得观测（按年份倒序找第一个 value!==null）。 */
export function getLatest(indicatorId: string, countryCode: string): ProductLatest {
  const series = getSeries(indicatorId, countryCode);
  for (let i = series.length - 1; i >= 0; i--) {
    if (series[i].value !== null) {
      return { value: series[i].value, year: series[i].year, status: series[i].status };
    }
  }
  return { value: null, year: null, status: "missing" };
}

/**
 * 自 sinceYear 起到最新可得年的客观变化。仅当两端均有真实观测才返回，否则 null。
 * 不做任何加权或综合。
 */
export function getChangeSince(
  indicatorId: string,
  countryCode: string,
  sinceYear: number
): ProductChange | null {
  const series = getSeries(indicatorId, countryCode);
  const from = series.find((p) => p.year === sinceYear && p.value !== null);
  const latest = getLatest(indicatorId, countryCode);
  if (!from || !latest || latest.value === null || from.value === null) return null;
  const absChange = latest.value - from.value;
  const relChange = from.value !== 0 ? (absChange / from.value) * 100 : null;
  return {
    fromYear: from.year,
    fromValue: from.value,
    toYear: latest.year as number,
    toValue: latest.value,
    absChange,
    relChange,
  };
}

function toProductBreak(b: RawBreak): ProductBreak {
  return { year: b.year, type: b.type, description: b.description };
}

/**
 * 数据证据（provenance）投影。可追溯回：
 * - 数据源注册表（organization / license / url）
 * - 系列代码、vintage、快照 SHA-256、抓取请求 URL（realDataset.sources）
 * - 该指标×国家的 SeriesBreak（口径/方法变化提示）
 */
export function getProvenance(indicatorId: string, countryCode: string): ProductProvenance {
  const meta = RAW.sources[indicatorId];
  const srcReg = meta ? SOURCE_REGISTRY_MAP[meta.sourceId] : undefined;
  const leaf = RAW.curated[indicatorId]?.[countryCode];
  const latestYear = Object.keys(leaf ?? {})
    .map(Number)
    .sort((a, b) => b - a)[0];
  const latestLeaf = latestYear !== undefined ? leaf?.[String(latestYear)] : undefined;
  const breaks = (RAW.breaks ?? [])
    .filter((b) => b.indicatorId === indicatorId && b.countryCode === countryCode)
    .map(toProductBreak);

  const ind = PRODUCT_INDICATOR_MAP[indicatorId];
  const country = PRODUCT_COUNTRY_MAP[countryCode];

  return {
    indicatorId,
    countryCode,
    indicatorNameZh: ind?.nameZh ?? indicatorId,
    indicatorNameEn: ind?.nameEn ?? indicatorId,
    sourceId: meta?.sourceId ?? "",
    sourceName: meta?.sourceName ?? REAL_DATA_SOURCE,
    organization: srcReg?.organization ?? "",
    seriesCode: meta?.seriesCode ?? "",
    vintage: meta?.vintage ?? RAW.vintage,
    license: meta?.license ?? srcReg?.license ?? "",
    url: meta?.url ?? srcReg?.baseUrl ?? null,
    snapshotHash: meta?.snapshotHash ?? null,
    requestUrl: meta?.requestUrl ?? null,
    observationStatus: metaStatus(latestLeaf),
    retrievedAt: RAW.generatedAt,
    breaks,
    note:
      "数值来自 World Bank WDI 官方接口真实抓取（realPilot，单一 vintage）。" +
      "IMF 历史配对 vintage 在本阶段不可用（见 Phase 17J 收官），故不展示跨 vintage 修订对比；" +
      "如有 SeriesBreak，仅作方法/口径变化提示，不构成因果结论。",
  };
}

/* ---------- 数值格式化（UI 展示，不改数值） ---------- */

export function formatValue(value: number | null, format: ProductValueFormat): string {
  if (value === null || value === undefined) return "—";
  switch (format) {
    case "currency":
      return "$" + Math.round(value).toLocaleString("en-US");
    case "percent":
      return value.toFixed(1) + "%";
    case "number":
    default:
      return value.toFixed(value >= 100 ? 0 : 2);
  }
}

export function countryNameZh(code: string): string {
  return PRODUCT_COUNTRY_MAP[code]?.nameZh ?? code;
}

export function countryNameEn(code: string): string {
  return PRODUCT_COUNTRY_MAP[code]?.nameEn ?? code;
}

/** 默认产品核心指标（首页快照卡使用，独立展示，不加权） */
export const CORE_SNAPSHOT_INDICATORS = ["gdpPerCapita", "lifeExpectancy", "infantMortality"];
