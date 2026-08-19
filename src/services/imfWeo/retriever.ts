/**
 * Phase 9B.1 — IMF WEO 编排器（获取 → 缓存 → 标准化 → Git 证据）。
 *
 * 网络仅在 mode="real" 时触发（§十五 一次真实获取）。mode="mock" 仅用注入的原始文本，不联网。
 * 严格边界：
 * - raw 仅仓库外（PHASE9_RAW_CACHE_ROOT，仓库内则失败，禁止默认回退到仓库）；
 * - write-once + 独立备份 + hash 校验；
 * - PUBLICATION_DATE === 2026-04-14 edition guard（否则立即失败，不写 staged）；
 * - 不修改 Phase 8 任何冻结路径；
 * - 不计算正式跨源差异统计（§十六）。
 */
import { writeFileSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type {
  ImfWeoRequestSpec,
  ImfWeoStandardizedRecord,
  ImfWeoRetrievalManifest,
  RetrievalMode,
  BackupRelationship,
} from "./imfWeoTypes";
import { parseSdmx, validateEditionGuard, EXPECTED_PUBLICATION_DATE } from "./sdmxParser";
import { buildStandardizedRecords, validateStandardizedRecords } from "./standardize";
import {
  assertCacheRootOutsideRepo,
  assertRootsSeparate,
  writeToRoot,
  buildRawFileName,
  normalizeRoot,
  rootDriveLetter,
  rehashFile,
} from "./rawCache";
import { sha256 } from "../realData/hash";

/** 固定数据契约（§四 + §七）。不可变，全阶段共享。 */
export const IMF_WEO_REQUEST_SPEC: ImfWeoRequestSpec = {
  schemaVersion: "1.0.0",
  sourceId: "IMF_WEO",
  dataflow: "IMF.RES:WEO",
  structureVersion: "9.0.0",
  selectedEdition: "April 2026",
  expectedPublicationDate: "2026-04-14",
  indicator: "NGDP_RPCH",
  frequency: "A",
  countries: ["CHN", "USA", "JPN", "IND"],
  yearStart: 2000,
  yearEnd: 2023,
  latestWEOUpdateKnownAtImplementation: "July 2026 Update",
  selectedEditionRemains: "April 2026",
  mixLatestUpdateIntoDataset: false,
  distributionSource: "IMF Data Portal",
  officialLandingPage: "https://www.imf.org/en/Publications/WEO/weo-database/2026/04/weo-data",
  requestUrlTemplate:
    "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.RES/WEO/9.0.0/{countries}.{indicator}.{frequency}?attributes=all&measures=all",
  retrievalModePreference: "sdmxEditionGuardedFallback",
  rawRepositoryPolicy: "externalOnly",
  attributionRequired: true,
};

const SDMX_BASE = "https://api.imf.org/external/sdmx/3.0";
const SDMX_DATA_PATH = "/data/dataflow/IMF.RES/WEO/9.0.0";

export interface RunOptions {
  /** §二：raw 缓存根（仓库外，显式配置）。 */
  rawCacheRoot: string;
  /** §二：backup 缓存根（仓库外，独立根，显式配置；禁止默认 raw 子目录）。 */
  backupCacheRoot: string;
  mode: "mock" | "real";
  /** mock 模式：注入的 SDMX 原始文本（不联网）。 */
  mockRawText?: string;
  /** 仓库根（默认 process.cwd()）。用于校验双根不在仓库内 + 解析默认输出根。 */
  repoRoot?: string;
  /**
   * 显式独立输出根（隔离写入）。测试 MUST 传入仓库外临时目录（如 tmp/phase9-test-<random>/），
   * 以隔离 staged / manifests / requests，避免污染正式 data/phase9 产物。
   * 生产（真实获取）省略本字段 → 默认输出根 = join(repoRoot, "data", "phase9")。
   * 生产默认路径与测试路径严格分离；禁止依赖"真实获取最后运行"来规避污染。
   */
  outDir?: string;
  /** 跳过写 Git 证据 / staged（仅用于纯逻辑单测）。 */
  skipWrite?: boolean;
}

export interface RunResult {
  retrievalMode: RetrievalMode;
  httpStatus: number;
  publicationDate: string;
  editionGuardPassed: boolean;
  byteLength: number;
  rawSha256: string;
  backupSha256: string;
  rawAbsolutePath: string;
  backupAbsolutePath: string;
  rawWriteOnceVerified: boolean;
  backupWriteOnceVerified: boolean;
  backupRelationship: BackupRelationship;
  cacheRelativePath: string;
  backupRelativePath: string;
  recordCount: number;
  countryRecordCounts: Record<string, number>;
  records: ImfWeoStandardizedRecord[];
  validated: ReturnType<typeof validateStandardizedRecords>;
}

function nowIso(): string {
  return new Date().toISOString();
}

function sdmxUrl(spec: ImfWeoRequestSpec): string {
  const countries = spec.countries.join("+");
  const path = `${SDMX_DATA_PATH}/${countries}.${spec.indicator}.${spec.frequency}`;
  return `${SDMX_BASE}${path}?attributes=all&measures=all`;
}

function staticUrlFallbackNote(): string {
  return "static file download blocked/unavailable; fell back to SDMX edition-guarded path";
}

/** 真实模式：尝试 April 2026 官方静态文件下载；失败则回退 SDMX。 */
async function acquireReal(spec: ImfWeoRequestSpec): Promise<{
  rawText: string;
  meta: {
    retrievalMode: RetrievalMode;
    httpStatus: number;
    contentType: string;
    contentDisposition: string | null;
    byteLength: number;
    publicationDate: string;
    updateDate: string | null;
    sdmxStructureVersion: string;
    retrievedAt: string;
    resolvedDownloadUrl?: string;
    redirectChain?: string[];
  };
}> {
  // ---- 首选：静态文件（解析真实下载链接，不编造） ----
  try {
    const landing = await fetch(spec.officialLandingPage, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; NDC-Phase9B1/1.0)" },
    });
    if (landing.ok) {
      const html = await landing.text();
      const m = html.match(/href="([^"]*WEO[^"]*(?:2026|Apr)[^"]*(?:all|zip|csv|xlsx?)[^"]*)"/i);
      if (m) {
        const resolved = new URL(m[1], spec.officialLandingPage).href;
        const fileRes = await fetch(resolved, {
          headers: { "User-Agent": "Mozilla/5.0 (compatible; NDC-Phase9B1/1.0)" },
        });
        if (fileRes.ok) {
          const buf = Buffer.from(await fileRes.arrayBuffer());
          const text = buf.toString("utf-8");
          // 文件内容/元数据须明确标识 April 2026
          if (/April\s*2026|WEOApr2026|2026-04-14/i.test(text) && text.length > 100) {
            return {
              rawText: text,
              meta: {
                retrievalMode: "immutableEditionSpecific",
                httpStatus: fileRes.status,
                contentType: fileRes.headers.get("content-type") ?? "application/octet-stream",
                contentDisposition: fileRes.headers.get("content-disposition"),
                byteLength: buf.length,
                publicationDate: EXPECTED_PUBLICATION_DATE,
                updateDate: null,
                sdmxStructureVersion: spec.structureVersion,
                retrievedAt: nowIso(),
                resolvedDownloadUrl: resolved,
              },
            };
          }
        }
      }
    }
  } catch {
    // 静态路径失败（如 WAF 403）→ 回退 SDMX
  }

  // ---- 回退：SDMX 3.0（edition guard） ----
  const url = sdmxUrl(spec);
  const res = await fetch(url, {
    headers: { "User-Agent": "NDC-Phase9B1/1.0", Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`SDMX 获取失败：HTTP ${res.status} @ ${url}`);
  }
  const text = await res.text();
  const parsed = parseSdmx(text);
  if (!validateEditionGuard(parsed.publicationDate)) {
    throw new Error(
      `edition guard 失败：PUBLICATION_DATE=${parsed.publicationDate} 期望 ${EXPECTED_PUBLICATION_DATE}`
    );
  }
  const buf = Buffer.from(text, "utf-8");
  return {
    rawText: text,
    meta: {
      retrievalMode: "sdmxEditionGuardedFallback",
      httpStatus: res.status,
      contentType: res.headers.get("content-type") ?? "application/json",
      contentDisposition: res.headers.get("content-disposition"),
      byteLength: buf.length,
      publicationDate: parsed.publicationDate ?? EXPECTED_PUBLICATION_DATE,
      updateDate: parsed.updateDate,
      sdmxStructureVersion: spec.structureVersion,
      retrievedAt: nowIso(),
      resolvedDownloadUrl: url,
    },
  };
}

/**
 * 主入口。mode="mock" 用 opts.mockRawText（SDMX 文本）直接走解析+缓存+标准化；
 * mode="real" 联网获取（静态优先，SDMX 回退）。
 */
export async function runPhase9B1(opts: RunOptions): Promise<RunResult> {
  const repoRoot = opts.repoRoot ?? process.cwd();
  // §二：两个根都必须显式配置 + 仓库外 + 互不包含
  if (!opts.rawCacheRoot) throw new Error("PHASE9_RAW_CACHE_ROOT 未设置（禁止默认写入仓库）");
  if (!opts.backupCacheRoot) {
    throw new Error(
      "PHASE9_RAW_BACKUP_ROOT 未设置（backup 根必须显式配置，禁止默认 raw 子目录）"
    );
  }
  assertCacheRootOutsideRepo(opts.rawCacheRoot, repoRoot);
  assertCacheRootOutsideRepo(opts.backupCacheRoot, repoRoot);
  assertRootsSeparate(opts.rawCacheRoot, opts.backupCacheRoot);
  // 生产默认输出根 = data/phase9；测试必须显式传入独立临时目录（outDir），避免污染正式产物。
  const outputRoot = opts.outDir ? opts.outDir : join(repoRoot, "data", "phase9");
  const spec = IMF_WEO_REQUEST_SPEC;

  // ---- 获取原始文本 ----
  let rawText: string;
  let meta:
    | Awaited<ReturnType<typeof acquireReal>>["meta"]
    | {
        retrievalMode: RetrievalMode;
        httpStatus: number;
        contentType: string;
        contentDisposition: string | null;
        byteLength: number;
        publicationDate: string;
        updateDate: string | null;
        sdmxStructureVersion: string;
        retrievedAt: string;
      };

  if (opts.mode === "real") {
    const r = await acquireReal(spec);
    rawText = r.rawText;
    meta = r.meta;
  } else {
    if (!opts.mockRawText) throw new Error("mock 模式需要 mockRawText");
    rawText = opts.mockRawText;
    const parsed = parseSdmx(rawText);
    meta = {
      retrievalMode: "sdmxEditionGuardedFallback",
      httpStatus: 200,
      contentType: "application/json",
      contentDisposition: null,
      byteLength: Buffer.byteLength(rawText, "utf-8"),
      publicationDate: parsed.publicationDate ?? EXPECTED_PUBLICATION_DATE,
      updateDate: parsed.updateDate,
      sdmxStructureVersion: spec.structureVersion,
      retrievedAt: nowIso(),
    };
  }

  // ---- edition guard（SDMX 模式已由解析得到；mock 模式同样强制校验） ----
  const parsed = parseSdmx(rawText);
  const guardPassed = validateEditionGuard(parsed.publicationDate);
  if (!guardPassed) {
    throw new Error(
      `edition guard 失败：PUBLICATION_DATE=${parsed.publicationDate} 期望 ${EXPECTED_PUBLICATION_DATE}；不写 staged`
    );
  }

  // ---- 写仓库外 raw 与 backup（双根，分别 write-once） ----
  const rawSha = sha256(rawText);
  const fileName = buildRawFileName(spec.selectedEdition, spec.dataflow, spec.indicator, rawSha);
  const relDir = `imf-weo/${spec.selectedEdition.toLowerCase().replace(/\s+/g, "-")}/raw`;
  // raw 根
  const rawRes = writeToRoot({ root: opts.rawCacheRoot, relDir, fileName, content: rawText });
  // backup 根（独立根，不同目录子树）
  const backupRes = writeToRoot({ root: opts.backupCacheRoot, relDir, fileName, content: rawText });
  // §八：raw 与 backup 写入后必须分别重新读取并计算 SHA-256
  const rawReSha = rehashFile(rawRes.absolutePath);
  const backupReSha = rehashFile(backupRes.absolutePath);
  if (rawReSha !== rawSha || backupReSha !== rawSha) {
    throw new Error(`RAW/BACKUP 复读哈希不一致（raw=${rawReSha} backup=${backupReSha} expected=${rawSha}），拒绝继续`);
  }
  const rawWriteOnceVerified = rawRes.writeOnceVerified;
  const backupWriteOnceVerified = backupRes.writeOnceVerified;
  // backupRelationship：仅依据可被证据支持的事实（盘符是否同卷）
  const backupRelationship: BackupRelationship =
    rootDriveLetter(opts.rawCacheRoot) === rootDriveLetter(opts.backupCacheRoot)
      ? "sameVolumeBackupCopy"
      : "independentStorageUnverified";
  const cacheRelativePath = `${relDir}/${fileName}`;
  const backupRelativePath = `${relDir}/${fileName}`;

  // ---- 标准化 ----
  const records = buildStandardizedRecords(parsed.observations, {
    spec,
    rawSha256: rawReSha,
    retrievedAt: meta.retrievedAt,
    retrievalMode: meta.retrievalMode,
    derivationTypeRaw: null, // 9A.3：API 未返回 DERIVATION_TYPE
  });
  const validated = validateStandardizedRecords(records, spec);
  if (!validated.ok) {
    throw new Error(
      `标准化校验失败：${JSON.stringify({
        actual: validated.actual,
        theoretical: validated.theoretical,
        missing: validated.missing,
        duplicateCountryYear: validated.duplicateCountryYear,
        nonNumeric: validated.nonNumeric,
        perCountry: validated.perCountry,
      })}`
    );
  }

  const countryRecordCounts: Record<string, number> = {};
  for (const r of records) countryRecordCounts[r.country] = (countryRecordCounts[r.country] ?? 0) + 1;

  // ---- 写 Git 证据（staged / manifest / request），全部落在 outputRoot 下 ----
  if (!opts.skipWrite) {
    writeStaged(records, outputRoot);
    writeRequestSpec(spec, outputRoot);
    writeRetrievalManifest(
      {
        retrievedAt: meta.retrievedAt,
        httpStatus: meta.httpStatus,
        contentType: meta.contentType,
        contentDisposition: meta.contentDisposition,
        byteLength: meta.byteLength,
        rawSha256: rawReSha,
        backupSha256: backupReSha,
        publicationDate: meta.publicationDate,
        updateDate: meta.updateDate,
        editionGuardPassed: guardPassed,
        rawCacheRoot: normalizeRoot(opts.rawCacheRoot),
        backupCacheRoot: normalizeRoot(opts.backupCacheRoot),
        rawAbsolutePath: rawRes.absolutePath,
        backupAbsolutePath: backupRes.absolutePath,
        rawWriteOnceVerified,
        backupWriteOnceVerified,
        backupRelationship,
        rawCachePathReference: cacheRelativePath,
        backupPathReference: backupRelativePath,
        retrievalMode: meta.retrievalMode,
        recordCount: records.length,
        countryRecordCounts,
      },
      outputRoot
    );
  }

  return {
    retrievalMode: meta.retrievalMode,
    httpStatus: meta.httpStatus,
    publicationDate: meta.publicationDate,
    editionGuardPassed: guardPassed,
    byteLength: meta.byteLength,
    rawSha256: rawReSha,
    backupSha256: backupReSha,
    rawAbsolutePath: rawRes.absolutePath,
    backupAbsolutePath: backupRes.absolutePath,
    rawWriteOnceVerified,
    backupWriteOnceVerified,
    backupRelationship,
    cacheRelativePath,
    backupRelativePath,
    recordCount: records.length,
    countryRecordCounts,
    records,
    validated,
  };
}

function writeStaged(records: ImfWeoStandardizedRecord[], outputRoot: string): void {
  const dir = join(outputRoot, "staged", "imf-weo");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "ngdp-rpch-standardized.json"), JSON.stringify(records, null, 2));
}

export function writeRequestSpec(spec: ImfWeoRequestSpec, outputRoot: string): void {
  const dir = join(outputRoot, "requests");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "imf-weo-april-2026-ngdp-rpch.json");
  // write-once：已存在则不覆盖（保证可复现；首次由本阶段创建）
  if (existsSync(file)) return;
  const payload = {
    schemaVersion: spec.schemaVersion,
    sourceId: spec.sourceId,
    dataflow: spec.dataflow,
    structureVersion: spec.structureVersion,
    selectedEdition: spec.selectedEdition,
    expectedPublicationDate: spec.expectedPublicationDate,
    indicator: spec.indicator,
    frequency: spec.frequency,
    countries: spec.countries,
    yearStart: spec.yearStart,
    yearEnd: spec.yearEnd,
    latestWEOUpdateKnownAtImplementation: spec.latestWEOUpdateKnownAtImplementation,
    selectedEditionRemains: spec.selectedEditionRemains,
    mixLatestUpdateIntoDataset: spec.mixLatestUpdateIntoDataset,
    distributionSource: spec.distributionSource,
    officialLandingPage: spec.officialLandingPage,
    requestUrlTemplate: spec.requestUrlTemplate,
    retrievalMode: spec.retrievalModePreference,
    rawRepositoryPolicy: spec.rawRepositoryPolicy,
    attributionRequired: spec.attributionRequired,
    createdAt: nowIso(),
  };
  writeFileSync(file, JSON.stringify(payload, null, 2));
}

export function writeRetrievalManifest(
  m: Omit<ImfWeoRetrievalManifest, "schemaVersion" | "runId" | "responseSavedInGit">,
  outputRoot: string
): void {
  const dir = join(outputRoot, "manifests");
  mkdirSync(dir, { recursive: true });
  const runId = `phase9b1-${m.retrievedAt}`;
  const manifest: ImfWeoRetrievalManifest = {
    schemaVersion: "1.0.0",
    runId,
    ...m,
    responseSavedInGit: false,
  };
  writeFileSync(
    join(dir, "imf-weo-april-2026-ngdp-rpch-retrieval.json"),
    JSON.stringify(manifest, null, 2)
  );
}

export { staticUrlFallbackNote };
