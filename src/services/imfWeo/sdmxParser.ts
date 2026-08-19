/**
 * Phase 9B.1 — SDMX 3.0 响应解析与 edition 守卫。
 *
 * 实测 IMF.RES:WEO (SDMX 3.0) 真实结构（2026-04 探测确认）：
 *   doc.data.dataSets[0].series["<c>:<i>:<f>"].observations["<obsIdx>"] = ["<value>"]   // 数值为字符串数组
 *   doc.data.structures["0"].dimensions.series = [COUNTRY, INDICATOR, FREQUENCY]
 *       COUNTRY.values[i].id = "CHN"|"IND"|"JPN"|"USA"（顺序即 series key 的 c 下标）
 *   doc.data.structures["0"].dimensions.observation[0] = TIME_PERIOD
 *       .values[i].value = "1980".."2031"（obs 下标 → 年份的映射）
 *   doc.data.dataSets[0].attributes[PUBLICATION_DATE_idx] = ["2026-04-14T13:00:00Z"]   // dataSet 级，非 series 级
 *   doc.data.dataSets[0].attributes[UPDATE_DATE_idx]     = ["2026-04-15T13:00:00Z"]
 *
 * edition 守卫（§五）：PUBLICATION_DATE（取日期部分）必须 === expectedPublicationDate。
 */

export interface ParsedImfObservation {
  country: string;
  indicator: string;
  frequency: string;
  year: string;
  value: number | null;
}

export interface ParsedSdmx {
  observations: ParsedImfObservation[];
  publicationDate: string | null;
  updateDate: string | null;
}

export const EXPECTED_PUBLICATION_DATE = "2026-04-14";

/** edition 守卫：PUBLICATION_DATE（日期部分）必须精确匹配。 */
export function validateEditionGuard(publicationDate: string | null): boolean {
  return publicationDate === EXPECTED_PUBLICATION_DATE;
}

interface SdmxDimValue {
  id?: string | null;
  value?: string | null;
  name?: string | null;
}
interface SdmxDimension {
  id: string;
  values?: SdmxDimValue[];
}
interface SdmxAttr {
  id: string;
}
interface SdmxStructure {
  dimensions?: { series?: SdmxDimension[]; observation?: SdmxDimension[] };
  attributes?: {
    dataSet?: SdmxAttr[];
    series?: SdmxAttr[];
    observation?: SdmxAttr[];
    dimensionGroup?: SdmxAttr[];
  };
}

/** 观测值：可能是 ["<num>"] 或 null/缺失。返回 number 或 null（缺失）。 */
function parseObsValue(raw: unknown): number | null {
  let v: unknown = raw;
  if (Array.isArray(v)) {
    if (v.length === 0) return null;
    v = v[0];
  }
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || Number.isNaN(n)) return null;
  return n;
}

/** 从属性值（可能带 T 时间的字符串或数组）提取日期部分 YYYY-MM-DD。 */
function extractDateOnly(raw: unknown): string | null {
  if (Array.isArray(raw)) raw = raw[0];
  if (typeof raw !== "string") return null;
  const t = raw.indexOf("T");
  return t >= 0 ? raw.slice(0, t) : raw;
}

/**
 * 解析 SDMX 3.0 JSON 文本。
 * 关键差异（相对旧 fixture 假设）：
 *  - 结构在 data.structures["0"]（非 data.structure）；
 *  - series 为对象，key 三段 "<c>:<i>:<f>"（非四段）；
 *  - observations 为对象，key 为 obs 下标，value 为 ["<num>"]；
 *  - 年份来自 observation 维度的 values[].value；
 *  - PUBLICATION_DATE 在 dataSet 级 attributes（按 schema 索引定位）。
 */
export function parseSdmx(jsonText: string): ParsedSdmx {
  const doc = JSON.parse(jsonText);
  const data = doc?.data;
  if (!data || !Array.isArray(data.dataSets) || !data.dataSets[0]) {
    throw new Error("SDMX 解析失败：缺少 data.dataSets[0]");
  }
  const struct = data.structures?.["0"];
  if (!struct?.dimensions?.series || !struct?.dimensions?.observation) {
    throw new Error("SDMX 解析失败：缺少 data.structures['0'].dimensions");
  }

  const seriesDims = struct.dimensions.series as SdmxDimension[];
  const obsDims = struct.dimensions.observation as SdmxDimension[];
  const countryDim = seriesDims.find((d) => d.id === "COUNTRY");
  const indicatorDim = seriesDims.find((d) => d.id === "INDICATOR");
  const freqDim = seriesDims.find((d) => d.id === "FREQUENCY");
  const timeDim = obsDims.find((d) => d.id === "TIME_PERIOD");
  if (!countryDim || !indicatorDim || !freqDim || !timeDim) {
    throw new Error("SDMX 解析失败：维度缺失（COUNTRY/INDICATOR/FREQUENCY/TIME_PERIOD）");
  }

  // dataSet 级属性 schema：定位 PUBLICATION_DATE / UPDATE_DATE 索引
  const dsAttrSchema: SdmxAttr[] = struct.attributes?.dataSet ?? [];
  const pubIdx = dsAttrSchema.findIndex((a) => a.id === "PUBLICATION_DATE");
  const updIdx = dsAttrSchema.findIndex((a) => a.id === "UPDATE_DATE");

  const ds0 = data.dataSets[0] as {
    attributes?: unknown[];
    series?: Record<string, unknown>;
  };
  let publicationDate: string | null = null;
  let updateDate: string | null = null;
  const dsAttrs = ds0.attributes;
  if (pubIdx >= 0 && Array.isArray(dsAttrs) && dsAttrs[pubIdx] != null) {
    publicationDate = extractDateOnly(dsAttrs[pubIdx]);
  }
  if (updIdx >= 0 && Array.isArray(dsAttrs) && dsAttrs[updIdx] != null) {
    updateDate = extractDateOnly(dsAttrs[updIdx]);
  }

  const series = ds0.series;
  if (!series || typeof series !== "object") {
    throw new Error("SDMX 解析失败：缺少 data.dataSets[0].series");
  }

  const result: ParsedImfObservation[] = [];
  for (const [key, nodeRaw] of Object.entries(series)) {
    const parts = key.split(":").map((p) => parseInt(p, 10));
    if (parts.length < 3 || parts.some((n) => Number.isNaN(n))) {
      throw new Error(`SDMX 解析失败：非法 series key "${key}"`);
    }
    const [cIdx, iIdx, fIdx] = parts;
    const country = countryDim.values?.[cIdx]?.id ?? null;
    const indicator = indicatorDim.values?.[iIdx]?.id ?? null;
    const frequency = freqDim.values?.[fIdx]?.id ?? null;
    if (!country || !indicator || !frequency) {
      throw new Error(`SDMX 解析失败：series key ${key} 解析到空维度值`);
    }

    const node = nodeRaw as { observations?: Record<string, unknown> };
    const obs = node?.observations ?? {};
    for (const [tIdxStr, rawVal] of Object.entries(obs)) {
      const tIdx = parseInt(tIdxStr, 10);
      const yearVal = timeDim.values?.[tIdx]?.value ?? null;
      if (!yearVal) {
        throw new Error(`SDMX 解析失败：observations[${tIdxStr}] 无法映射年份`);
      }
      result.push({
        country,
        indicator,
        frequency,
        year: yearVal,
        value: parseObsValue(rawVal),
      });
    }
  }

  return { observations: result, publicationDate, updateDate };
}
