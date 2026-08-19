/**
 * Phase 17A — WDI 真实抓取与标准化（§十/§十一/§十三）。
 *
 * - 真实调用 World Bank WDI API v2（per_country/per_indicator）；
 * - 原始响应用 write-once 方式落仓库外缓存（rawCacheDir）；
 * - 逐指标计算原始响应 SHA-256，供 manifest 与标准化记录溯源；
 * - 捕获请求参数、retrievedAt、响应头（etag/last-modified = 源版本）；
 * - 产出标准化记录（BackboneRecord），不插值、不填充、不拼接。
 *
 * 复用 canonical 工具：src/services/realData/hash.ts（sha256 / sha256File）。
 */

import { writeFileSync, mkdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { sha256, sha256File } from "../realData/hash";
import type {
  Phase17aIndicatorSpec,
  Phase17aCountrySpec,
  BackboneRecord,
} from "./phase17aTypes";

const WB_BASE = "https://api.worldbank.org/v2";
const HTTP_TIMEOUT_MS = 30_000;
const MAX_RETRY = 3;
const BASE_BACKOFF_MS = 800;
const MAX_BACKOFF_MS = 8_000;
const PER_PAGE = 2000;
const SOURCE_ID = "WORLD_BANK_WDI";

interface WdiEntry {
  indicator?: { id: string; value: string };
  country?: { id: string; value: string };
  countryiso3code?: string;
  date?: string;
  value?: number | null;
  unit?: string;
  obs_status?: string;
  decimal?: number;
}

interface FetchedPage {
  text: string;
  status: number;
  headers: Record<string, string>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function extractHeaders(res: Response): Record<string, string> {
  const wanted = ["etag", "last-modified", "content-type", "date", "cache-control"];
  const out: Record<string, string> = {};
  for (const k of wanted) {
    const v = res.headers.get(k);
    if (v) out[k] = v;
  }
  return out;
}

async function fetchPageText(urlBase: string, page: number): Promise<FetchedPage> {
  const url = `${urlBase}&page=${page}`;
  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), HTTP_TIMEOUT_MS);
    try {
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      const text = await res.text();
      if (res.status === 429 || res.status >= 500) {
        attempt++;
        if (attempt > MAX_RETRY) throw new Error(`WB HTTP ${res.status}（page ${page}，重试耗尽）`);
        const backoff = Math.min(BASE_BACKOFF_MS * 2 ** (attempt - 1), MAX_BACKOFF_MS);
        await sleep(backoff);
        continue;
      }
      if (!res.ok) throw new Error(`WB HTTP ${res.status}（page ${page}）`);
      const ct = res.headers.get("content-type") ?? "";
      if (!ct.includes("json")) throw new Error(`WB 响应非 JSON：content-type=${ct}`);
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error(`WB 响应 JSON 解析失败（page ${page}）`);
      }
      if (!Array.isArray(parsed) || !Array.isArray((parsed as unknown[])[1])) {
        throw new Error(`WB 响应格式异常：非 [meta, data[]]（page ${page}）`);
      }
      return { text, status: res.status, headers: extractHeaders(res) };
    } catch (e) {
      clearTimeout(timer);
      if (e instanceof Error && (e.name === "AbortError" || /fetch failed|network/i.test(e.message))) {
        attempt++;
        if (attempt > MAX_RETRY) throw new Error(`WB 网络错误（page ${page}，重试耗尽）: ${e.message}`);
        const backoff = Math.min(BASE_BACKOFF_MS * 2 ** (attempt - 1), MAX_BACKOFF_MS);
        await sleep(backoff);
        continue;
      }
      throw e;
    }
  }
}

export interface FetchIndicatorOptions {
  spec: Phase17aIndicatorSpec;
  countries: Phase17aCountrySpec[];
  startYear: number;
  endYear: number;
  retrievedAt: string;
  rawCacheDir: string;
}

export interface FetchIndicatorResult {
  indicatorCode: string;
  retrievedAt: string;
  rawCachePath: string;
  responseSha256: string;
  responseHeaders: Record<string, string>;
  httpStatus: number;
  expectedTotal: number;
  parsedTotal: number;
  duplicateCount: number;
  recordCount: number;
  byteSize: number;
  requestUrl: string;
  requestParams: { country: string; indicator: string; format: string; date: string; per_page: string };
  records: BackboneRecord[];
}

/**
 * 抓取单个指标（4 国）。若 write-once 原始缓存已存在则直接复用（不重新联网）。
 */
export async function fetchIndicator(opts: FetchIndicatorOptions): Promise<FetchIndicatorResult> {
  const { spec, countries, startYear, endYear, retrievedAt, rawCacheDir } = opts;
  const countryCodes = countries.map((c) => c.countryCode);
  const countryParam = countryCodes.join(";");
  const dateRange = `${startYear}:${endYear}`;
  const urlBase = `${WB_BASE}/country/${encodeURIComponent(countryParam)}/indicator/${encodeURIComponent(
    spec.indicatorCode
  )}?format=json&date=${dateRange}&per_page=${PER_PAGE}`;

  mkdirSync(rawCacheDir, { recursive: true });
  const rawPath = join(rawCacheDir, `${spec.indicatorCode}__${retrievedAt}.json`);

  let rawText: string;
  let headers: Record<string, string> = {};
  let httpStatus = 0;
  let expectedTotal = 0;

  if (existsSync(rawPath)) {
    // write-once 缓存命中：不重新联网，直接读取证据
    rawText = readFileSync(rawPath, "utf-8");
    httpStatus = 200;
  } else {
    const first = await fetchPageText(urlBase, 1);
    const parsed = JSON.parse(first.text) as unknown[];
    const meta = (parsed[0] ?? {}) as { pages?: number; total?: number };
    const pages = meta.pages ?? 1;
    expectedTotal = meta.total ?? 0;
    httpStatus = first.status;
    headers = first.headers;

    const allData: WdiEntry[] = [];
    for (let p = 1; p <= pages; p++) {
      const r = p === 1 ? first : await fetchPageText(urlBase, p);
      const j = JSON.parse(r.text) as unknown[];
      const data = ((j[1] as WdiEntry[]) ?? []) as WdiEntry[];
      allData.push(...data);
      if (p === 1) headers = r.headers;
    }
    // write-once：仅当不存在时写入
    rawText = JSON.stringify([meta, allData], null, 2);
    writeFileSync(rawPath, rawText);
  }

  const responseSha256 = sha256File(rawPath);
  const byteSize = statSync(rawPath).size;

  const parsed = JSON.parse(rawText) as unknown[];
  const data = ((parsed[1] as WdiEntry[]) ?? []) as WdiEntry[];

  const seen = new Set<string>();
  let duplicateCount = 0;
  let parsedTotal = 0;
  let nullCount = 0;

  const records: BackboneRecord[] = [];
  for (const e of data) {
    const code = e.countryiso3code || e.country?.id;
    if (!code || !countryCodes.includes(code)) continue;
    const year = parseInt(e.date ?? "", 10);
    if (!Number.isFinite(year)) continue;
    parsedTotal++;
    const value = e.value == null ? null : Number(e.value);
    if (value == null) nullCount++;
    const key = `${code}|${year}`;
    if (seen.has(key)) duplicateCount++;
    else seen.add(key);

    const isMissing = value == null;
    const record: BackboneRecord = {
      countryCode: code,
      indicatorCode: spec.indicatorCode,
      year,
      value,
      unit: e.unit && e.unit.trim() ? e.unit : spec.unit,
      sourceId: SOURCE_ID,
      responseSha256,
      dataType: "internationalOrganizationEstimate",
      comparabilityStatus: spec.crossCountryComparability,
      observationStatus: isMissing ? "missing" : "officialUnspecified",
      isMissing,
      methodologyWarning: [...spec.methodologyWarnings, ...(e.obs_status ? [`wdi_obs_status:${e.obs_status}`] : [])],
      seriesBreak: null,
    };
    records.push(record);
  }

  return {
    indicatorCode: spec.indicatorCode,
    retrievedAt,
    rawCachePath: rawPath,
    responseSha256,
    responseHeaders: headers,
    httpStatus,
    expectedTotal,
    parsedTotal,
    duplicateCount,
    recordCount: records.filter((r) => !r.isMissing).length,
    byteSize,
    requestUrl: `${urlBase}&page=1`,
    requestParams: { country: countryParam, indicator: spec.indicatorCode, format: "json", date: dateRange, per_page: String(PER_PAGE) },
    records,
  };
}
