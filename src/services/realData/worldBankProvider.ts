import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import type {
  DataRequest,
  DataFetchResult,
  RawObservation,
  RealDataProvider,
  IndicatorRegistryEntry,
  RawSnapshotMetadata,
  RealSnapshotManifest,
  VintagePolicy,
  PaginationAudit,
} from "../../data/real/types";
import { SOURCE_REGISTRY_MAP } from "../../data/real/sourceRegistry";
import { INDICATOR_REGISTRY_MAP } from "../../data/real/indicatorRegistry";
import { sha256, sha256File } from "./hash";

const WB_BASE = "https://api.worldbank.org/v2";
/** Parser 组件版本（canonical semver，Phase 8.10.6 冻结）。
 *  legacy: "real-1.0" */
export const PARSER_VERSION = "1.0.0";
/** World Bank Provider 组件版本（canonical semver，Phase 8.10.6 冻结）。
 *  legacy: "wb-provider-1.0" */
export const PROVIDER_VERSION = "1.0.0";

/** 网络请求超时（毫秒） */
const HTTP_TIMEOUT_MS = 30_000;
/** 限流/5xx 最大重试次数（不无限重试） */
const MAX_RETRY = 3;
/** 基础退避（毫秒），指数增长后封顶 */
const BASE_BACKOFF_MS = 800;
const MAX_BACKOFF_MS = 8_000;

export interface WorldBankProviderOptions {
  /** 快照根目录（fixture 或真实抓取落盘处） */
  snapshotRoot: string;
  /** 是否允许联网抓取（默认 false：仅读本地快照，保证测试可复现） */
  allowNetwork?: boolean;
  /**
   * 显式 vintage 覆盖（YYYY-MM-DD）。真实抓取时即"抓取日(retrievedAt)"。
   * 提供时忽略 vintagePolicy/asOfDate。
   */
  vintage?: string;
  /** vintage 选择策略（未显式指定 vintage 时生效） */
  vintagePolicy?: VintagePolicy;
  /** asOfDate 策略下，只选择 <= 该日期的快照 */
  asOfDate?: string;
  /**
   * 真实抓取时是否请求全部国家（country=all）。
   * true：拉取官方全量响应（多页），client 端按 pilot 国家过滤 —— 更贴近真实 API 结构、可验证分页；
   * false：仅请求 request.countryCodes（单/多国，通常单页）。
   */
  fetchAllCountries?: boolean;
}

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
  meta: { pages?: number; total?: number; per_page?: number };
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

/**
 * 在可用的快照目录下选择一个 vintage（§13 vintage 管理）。
 */
export function selectVintageDir(
  available: string[],
  policy: VintagePolicy = "latest",
  asOfDate?: string,
  exactVintage?: string
): string | null {
  if (available.length === 0) return null;
  if (policy === "exactVintage") {
    return available.includes(exactVintage ?? "") ? (exactVintage as string) : null;
  }
  if (policy === "asOfDate") {
    const eligible = available.filter((v) => !asOfDate || v <= asOfDate).sort();
    return eligible.length ? eligible[eligible.length - 1] : null;
  }
  return [...available].sort()[available.length - 1];
}

/**
 * World Bank WDI Provider（Phase 8 真实接入）。
 * - fixture 模式：读 tests/fixtures/world-bank 下的预置快照（response.json），不联网；
 * - 真实模式（allowNetwork=true）：HTTP GET（分页）→ 逐页落盘 response-page-NNN.json
 *   → 逐页 SHA-256 → manifest.json（汇总 hash + 完整请求参数 + 响应头版本）→ metadata.json；
 * - 每次真实抓取创建以 retrievedAt 命名的新目录，不覆盖旧快照；
 * - 非 null 观测统一标 `officialUnspecified`（WDI 通常不区分 observed/estimate，§10）；
 * - 每页单独 hash、跨页重复检测、分页完整性审计；
 * - 超时/限流(429)/5xx 指数退避重试（有上限，不无限重试）。
 */
export class WorldBankProvider implements RealDataProvider {
  readonly sourceId = "WORLD_BANK_WDI";
  private snapshotRoot: string;
  private allowNetwork: boolean;
  private explicitVintage?: string;
  private vintagePolicy: VintagePolicy;
  private asOfDate?: string;
  private fetchAllCountries: boolean;

  constructor(opts: WorldBankProviderOptions) {
    this.snapshotRoot = opts.snapshotRoot;
    this.allowNetwork = opts.allowNetwork ?? false;
    this.explicitVintage = opts.vintage;
    this.vintagePolicy = opts.vintagePolicy ?? "latest";
    this.asOfDate = opts.asOfDate;
    this.fetchAllCountries = opts.fetchAllCountries ?? false;
  }

  async validateRegistryEntry(indicator: IndicatorRegistryEntry): Promise<string[]> {
    const errors: string[] = [];
    const code = indicator.sourceSeriesCodes[this.sourceId];
    if (!code) errors.push(`指标 ${indicator.id} 缺少 ${this.sourceId} 系列代码`);
    if (!SOURCE_REGISTRY_MAP[this.sourceId]) errors.push(`数据源 ${this.sourceId} 未在 sourceRegistry 注册`);
    return errors;
  }

  /** 解析某指标应使用的 vintage（显式覆盖优先，否则按策略扫描磁盘目录） */
  private resolveVintage(indicatorId: string): string {
    if (this.explicitVintage) return this.explicitVintage;
    const base = join(this.snapshotRoot, this.sourceId, indicatorId);
    const avail = existsSync(base)
      ? readdirSync(base).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      : [];
    const sel = selectVintageDir(avail, this.vintagePolicy, this.asOfDate, this.explicitVintage);
    if (!sel) throw new Error(`WorldBankProvider: 指标 ${indicatorId} 在 ${base} 无可用 snapshot vintage`);
    return sel;
  }

  /** 原始快照目录 */
  private snapshotDir(indicatorId: string): string {
    return join(this.snapshotRoot, this.sourceId, indicatorId, this.resolveVintage(indicatorId));
  }

  private lookupSeriesCode(indicatorId: string): string {
    const entry = INDICATOR_REGISTRY_MAP[indicatorId];
    return entry?.sourceSeriesCodes[this.sourceId] ?? indicatorId;
  }

  // ===================== 网络抓取（真实模式） =====================

  /** 单次分页请求（含超时 + 限流/5xx 退避重试） */
  private async fetchPage(urlBase: string, page: number): Promise<FetchedPage> {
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
          if (attempt > MAX_RETRY) {
            throw new Error(`WB HTTP ${res.status}（page ${page}，重试 ${MAX_RETRY} 次耗尽）`);
          }
          const backoff = Math.min(BASE_BACKOFF_MS * 2 ** (attempt - 1), MAX_BACKOFF_MS);
          await sleep(backoff);
          continue;
        }
        if (!res.ok) throw new Error(`WB HTTP ${res.status}（page ${page}）`);
        const ct = res.headers.get("content-type") ?? "";
        if (!ct.includes("json")) {
          throw new Error(`WB 响应非 JSON：content-type=${ct}`);
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(text);
        } catch {
          throw new Error(`WB 响应 JSON 解析失败（page ${page}）`);
        }
        if (!Array.isArray(parsed) || !Array.isArray((parsed as unknown[])[1])) {
          throw new Error(`WB 响应格式异常：非 [meta, data[]]（page ${page}）`);
        }
        const meta = ((parsed as unknown[])[0] ?? {}) as FetchedPage["meta"];
        return { text, status: res.status, headers: extractHeaders(res), meta };
      } catch (e) {
        clearTimeout(timer);
        // 超时 / 网络错误 → 退避重试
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

  /**
   * 真实联网抓取并落盘（每指标一份 manifest）。
   * - 先取第 1 页拿 meta.pages / meta.total；
   * - 逐页抓取、落盘 response-page-NNN.json、逐页 hash；
   * - 跨页重复检测（country+year）；
   * - 写 manifest.json（逐页 hash 汇总）与 metadata.json；
   * - 分页不完整（fetchedPages < expectedPages）抛错 → 由 fetch 捕获并排除该指标。
   */
  private async fetchRemote(indicatorId: string, request: DataRequest, dir: string): Promise<PaginationAudit> {
    const series = this.lookupSeriesCode(indicatorId);
    const countryParam = this.fetchAllCountries ? "all" : request.countryCodes.join(";");
    const dateRange = `${request.startYear}:${request.endYear}`;
    const urlBase = `${WB_BASE}/country/${countryParam}/indicator/${series}?format=json&date=${dateRange}`;
    const PER_PAGE = 2000;
    const requestId = `wb-real-${this.resolveVintage(indicatorId)}-${indicatorId}`;
    mkdirSync(dir, { recursive: true });

    const first = await this.fetchPage(urlBase, 1);
    const expectedPages = first.meta.pages ?? 1;
    const expectedTotal = first.meta.total ?? 0;
    const perPage = first.meta.per_page ?? PER_PAGE;

    const pageHashes: RealSnapshotManifest["pageHashes"] = [];
    const seenKeys = new Set<string>();
    let duplicateCount = 0;
    let parsedTotal = 0;
    const missingPageNumbers: number[] = [];
    let fetchedPages = 0;

    for (let p = 1; p <= expectedPages; p++) {
      try {
        const r = p === 1 ? first : await this.fetchPage(urlBase, p);
        const file = join(dir, `response-page-${String(p).padStart(3, "0")}.json`);
        writeFileSync(file, r.text);
        const hash = sha256File(file);
        const size = statSync(file).size;
        pageHashes.push({ page: p, file, sha256: hash, byteSize: size });
        fetchedPages++;

        const parsed = JSON.parse(r.text) as unknown[];
        const data = (parsed[1] ?? []) as WdiEntry[];
        for (const e of data) {
          const code = e.countryiso3code || e.country?.id;
          const year = parseInt(e.date ?? "", 10);
          if (!code || !Number.isFinite(year)) continue;
          const key = `${code}|${year}`;
          if (seenKeys.has(key)) duplicateCount++;
          else seenKeys.add(key);
          parsedTotal++;
        }
      } catch (err) {
        missingPageNumbers.push(p);
        // 单页失败：记录并继续尝试后续页；若最终不完整则抛错
        if (p === 1) throw err; // 首页失败直接失败
      }
    }

    if (fetchedPages < expectedPages) {
      throw new Error(
        `分页不完整：指标 ${indicatorId} 期望 ${expectedPages} 页，实际获取 ${fetchedPages} 页（缺失 ${missingPageNumbers.join(",")}）`
      );
    }

    const combinedSha256 = sha256(pageHashes.map((h) => h.sha256).join("|"));
    const manifest: RealSnapshotManifest = {
      requestId,
      sourceId: this.sourceId,
      indicatorId,
      seriesCode: series,
      retrievedAt: this.resolveVintage(indicatorId),
      requestUrl: `${urlBase}&page=1`,
      requestParams: {
        country: countryParam,
        indicator: series,
        format: "json",
        date: dateRange,
        per_page: String(perPage),
      },
      httpStatus: first.status,
      contentType: first.headers["content-type"] ?? "application/json",
      responseHeaders: first.headers,
      perPage: perPage,
      expectedPages,
      fetchedPages,
      expectedTotal,
      parsedTotal,
      pageHashes,
      duplicateCount,
      missingPageNumbers,
      providerVersion: PROVIDER_VERSION,
      parserVersion: PARSER_VERSION,
      registryVersion: (await import("../../data/real/indicatorRegistry")).INDICATOR_REGISTRY_VERSION,
      combinedSha256,
    };
    writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest, null, 2));

    const totalBytes = pageHashes.reduce((a, h) => a + h.byteSize, 0);
    const meta: RawSnapshotMetadata = {
      sourceId: this.sourceId,
      indicatorId,
      requestUrl: manifest.requestUrl,
      requestParams: manifest.requestParams,
      retrievedAt: manifest.retrievedAt,
      httpStatus: manifest.httpStatus,
      contentType: manifest.contentType,
      byteSize: totalBytes,
      sha256: combinedSha256,
      license: SOURCE_REGISTRY_MAP[this.sourceId]?.license,
      parserVersion: PARSER_VERSION,
      sourceVersion: first.headers["etag"] || first.headers["last-modified"] || "",
    };
    writeFileSync(join(dir, "metadata.json"), JSON.stringify(meta, null, 2));

    return {
      requestId,
      expectedPages,
      fetchedPages,
      expectedTotal,
      parsedTotal,
      duplicateCount,
      missingPageNumbers,
      status: missingPageNumbers.length ? "fail" : duplicateCount > 0 ? "warning" : "pass",
    };
  }

  // ===================== fetch 入口 =====================

  async fetch(request: DataRequest): Promise<DataFetchResult> {
    const warnings: string[] = [];
    const allObs: RawObservation[] = [];
    let requestId = `wb-${this.explicitVintage ?? this.vintagePolicy}-${Date.now()}`;
    let lastSnapshotPath = "";
    let lastHash = "";

    for (const indicatorId of request.indicatorIds) {
      const dir = this.snapshotDir(indicatorId);
      const responsePath = join(dir, "response.json");
      const pageFiles = existsSync(dir)
        ? readdirSync(dir).filter((f) => /^response-page-\d+\.json$/.test(f))
        : [];

    let usedReal = false;
    if (pageFiles.length === 0 && !existsSync(responsePath)) {
      if (this.allowNetwork) {
        try {
          const audit = await this.fetchRemote(indicatorId, request, dir);
          usedReal = true;
          if (audit.status === "fail") {
            warnings.push(`指标 ${indicatorId} 分页不完整，已排除`);
            continue;
          }
          if (audit.status === "warning") {
            warnings.push(`指标 ${indicatorId} 分页存在重复观测 ${audit.duplicateCount} 条`);
          }
        } catch (e) {
          warnings.push(`指标 ${indicatorId} 真实抓取失败：${e instanceof Error ? e.message : String(e)}`);
          continue;
        }
      } else {
        warnings.push(`快照缺失且无网络：${responsePath}（dry-run 跳过）`);
        continue;
      }
    }

    // 解析：优先逐页文件（真实抓取），否则单文件 response.json（fixture）
    const afterDir = existsSync(dir)
      ? readdirSync(dir).filter((f) => /^response-page-\d+\.json$/.test(f))
      : [];
    let obs: RawObservation[];
    if (afterDir.length) {
      obs = await this.parseDir(dir);
    } else {
      obs = await this.parseSnapshot(responsePath);
    }

    const filtered = obs.filter(
      (o) =>
        request.countryCodes.includes(o.countryCode) &&
        o.referenceYear >= request.startYear &&
        o.referenceYear <= request.endYear
    );
    allObs.push(...filtered);

    if (usedReal || afterDir.length) {
      // 真实快照：读 manifest 取得 hash / path / requestId
      const mPath = join(dir, "manifest.json");
      if (existsSync(mPath)) {
        const m = JSON.parse(readFileSync(mPath, "utf-8")) as RealSnapshotManifest;
        lastSnapshotPath = mPath;
        lastHash = m.combinedSha256;
        requestId = m.requestId;
      }
    } else if (existsSync(responsePath)) {
      // fixture 模式：写 metadata（不覆盖）以便审计
      const hash = sha256File(responsePath);
      lastSnapshotPath = responsePath;
      lastHash = hash;
      const metaPath = join(dir, "metadata.json");
      if (!existsSync(metaPath)) {
        const meta: RawSnapshotMetadata = {
          sourceId: this.sourceId,
          indicatorId,
          requestUrl: `${WB_BASE}/country/all/indicator/${request.indicatorIds.join(";")}?format=json&date=${request.startYear}:${request.endYear}`,
          requestParams: { indicatorId, date: `${request.startYear}:${request.endYear}`, format: "json" },
          retrievedAt: `${this.resolveVintage(indicatorId)}T00:00:00Z`,
          httpStatus: 200,
          contentType: "application/json",
          byteSize: statSync(responsePath).size,
          sha256: hash,
          license: SOURCE_REGISTRY_MAP[this.sourceId]?.license,
          parserVersion: PARSER_VERSION,
        };
        mkdirSync(dirname(metaPath), { recursive: true });
        writeFileSync(metaPath, JSON.stringify(meta, null, 2));
      }
    }
    }

    return {
      observations: allObs,
      metadata: {
        sourceId: this.sourceId,
        requestId,
        retrievedAt: `${this.explicitVintage ?? this.asOfDate ?? new Date().toISOString().slice(0, 10)}T00:00:00Z`,
        snapshotPath: lastSnapshotPath,
        snapshotHash: lastHash,
      },
      warnings,
    };
  }

  // ===================== 解析 =====================

  /** 单文件解析（fixture 的 response.json，或单页快照） */
  async parseSnapshot(snapshotPath: string): Promise<RawObservation[]> {
    const parts = snapshotPath.split(/[\\/]/);
    const indicatorId = parts[parts.length - 3];
    const vintage = parts[parts.length - 2];
    const seriesCode = this.lookupSeriesCode(indicatorId);
    const fileHash = sha256File(snapshotPath);
    const raw = JSON.parse(readFileSync(snapshotPath, "utf-8"));
    const data: WdiEntry[] = Array.isArray(raw) ? raw[1] ?? [] : raw?.data ?? [];
    return data.map((e, i) => this.toRawObservation(e, indicatorId, vintage, seriesCode, 1, i, fileHash));
  }

  /** 多页目录解析（真实抓取）：逐页文件，带 rawPage / rawRecordIndex / 逐页 sourceFileHash */
  async parseDir(dir: string): Promise<RawObservation[]> {
    const files = readdirSync(dir)
      .filter((f) => /^response-page-\d+\.json$/.test(f))
      .sort((a, b) => {
        const pa = parseInt(a.match(/(\d+)/)?.[1] ?? "0", 10);
        const pb = parseInt(b.match(/(\d+)/)?.[1] ?? "0", 10);
        return pa - pb;
      });
    const out: RawObservation[] = [];
    for (const f of files) {
      const full = join(dir, f);
      const page = parseInt(f.match(/(\d+)/)?.[1] ?? "1", 10);
      const fileHash = sha256File(full);
      const indicatorId = full.split(/[\\/]/)[full.split(/[\\/]/).length - 3];
      const vintage = full.split(/[\\/]/)[full.split(/[\\/]/).length - 2];
      const seriesCode = this.lookupSeriesCode(indicatorId);
      const raw = JSON.parse(readFileSync(full, "utf-8"));
      const data: WdiEntry[] = Array.isArray(raw) ? raw[1] ?? [] : raw?.data ?? [];
      data.forEach((e, i) => {
        out.push(this.toRawObservation(e, indicatorId, vintage, seriesCode, page, i, fileHash));
      });
    }
    return out;
  }

  /** 单条 WDI 记录 → RawObservation（§10：非 null 一律 officialUnspecified） */
  private toRawObservation(
    e: WdiEntry,
    indicatorId: string,
    vintage: string,
    seriesCode: string,
    page: number,
    recordIndex: number,
    fileHash: string
  ): RawObservation {
    const code = e.countryiso3code || e.country?.id;
    const year = parseInt(e.date ?? "", 10);
    const value = e.value == null ? null : Number(e.value);
    const isMissing = value == null;
    return {
      indicatorId,
      countryCode: code ?? "",
      referenceYear: year,
      value,
      unit: e.unit ?? "",
      sourceId: this.sourceId,
      sourceSeriesCode: seriesCode,
      observationStatus: isMissing ? "missing" : "officialUnspecified",
      retrievedAt: `${vintage}T00:00:00Z`,
      vintage,
      sourceUrl: `${WB_BASE}/country/${code}/indicator/${seriesCode}?format=json`,
      sourceFileHash: fileHash,
      rawPage: page,
      rawRecordIndex: recordIndex,
      notes: [],
      qualityFlags: e.obs_status ? [`wdi_obs_status:${e.obs_status}`] : [],
    };
  }
}
