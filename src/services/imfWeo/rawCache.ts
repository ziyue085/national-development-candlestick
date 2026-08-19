/**
 * Phase 9B.1 — 仓库外 raw 缓存（双根：raw 根 与 backup 根，分别 write-once + 哈希校验）。
 *
 * 规则（§二/§三/§八）：
 * - 两个根都必须位于 Git 仓库外；
 * - 两个根都必须分别显式配置（backup 不得默认 raw 子目录）；
 * - 规范化绝对路径后，两者不得相等；
 * - 任一目录不得包含另一目录；
 * - raw 与 backup 分别执行 write-once 检查；
 * - raw 与 backup 写入后必须分别重新读取并计算 SHA-256；
 * - 不将完整 raw 加入 Git。
 */
import { existsSync, mkdirSync, writeFileSync, statSync } from "node:fs";
import { join, sep, resolve } from "node:path";
import { sha256, sha256File } from "../realData/hash";

/** 规范化根路径：处理 /d/... (git-bash) -> D:\...，并解析为绝对路径。 */
export function normalizeRoot(p: string): string {
  if (!p || typeof p !== "string") {
    throw new Error("缓存根未设置（禁止默认写入仓库）");
  }
  let s = p.trim();
  // git-bash 风格 /d/... -> D:\...
  const m = /^\/([a-zA-Z])\/(.*)$/.exec(s);
  if (m) {
    s = m[1].toUpperCase() + ":\\" + m[2];
  }
  return resolve(s);
}

/** 取根路径所在盘符（如 D: / C:），用于判定是否同卷。 */
export function rootDriveLetter(p: string): string {
  const r = normalizeRoot(p);
  const m = /^([A-Za-z]):/.exec(r);
  return m ? m[1].toUpperCase() : "";
}

/** 校验单个缓存根：缺失 / 仓库内 / 非绝对 -> 失败（§三）。 */
export function assertCacheRootOutsideRepo(cacheRoot: string, repoRoot: string): void {
  const root = normalizeRoot(cacheRoot);
  const repo = normalizeRoot(repoRoot);
  if (root === repo || root.startsWith(repo + sep) || root.startsWith(repo)) {
    throw new Error(`缓存根位于仓库内（${cacheRoot}），禁止`);
  }
}

/** 双根独立校验：均仓库外、不相等、互不包含（§二）。 */
export function assertRootsSeparate(rawRoot: string, backupRoot: string): void {
  const r = normalizeRoot(rawRoot);
  const b = normalizeRoot(backupRoot);
  if (r === b) {
    throw new Error(`raw 与 backup 根不得相等：both=${r}`);
  }
  if (b === r || b.startsWith(r + sep)) {
    throw new Error(`backup 根不得位于 raw 根内：backup=${b} raw=${r}`);
  }
  if (r.startsWith(b + sep)) {
    throw new Error(`raw 根不得位于 backup 根内：raw=${r} backup=${b}`);
  }
}

export interface WriteToRootResult {
  absolutePath: string;
  sha256: string;
  writeOnceVerified: boolean;
}

/**
 * 写入到指定根（write-once）：已存在则比 hash，hash 不同则失败（不覆盖）；
 * 返回绝对路径 / hash / writeOnceVerified。
 * @param root     仓库外缓存根（已校验）
 * @param relDir   相对缓存根的子目录（如 imf-weo/april-2026/raw）
 * @param fileName 文件名（应含 edition/dataflow/indicator/hash 前缀）
 * @param content  原始内容（string 或 Buffer）
 */
export function writeToRoot(opts: {
  root: string;
  relDir: string;
  fileName: string;
  content: string | Buffer;
}): WriteToRootResult {
  const dir = join(normalizeRoot(opts.root), opts.relDir);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, opts.fileName);
  const hash = sha256(opts.content);
  const buf = typeof opts.content === "string" ? Buffer.from(opts.content, "utf-8") : opts.content;

  if (existsSync(file)) {
    const existingHash = sha256File(file);
    if (existingHash !== hash) {
      throw new Error(
        `WRITE-ONCE 冲突：已存在文件 hash 不一致，拒绝覆盖（${file}）；existing=${existingHash} expected=${hash}`
      );
    }
    return { absolutePath: file, sha256: existingHash, writeOnceVerified: true };
  }

  writeFileSync(file, buf);
  const writtenHash = sha256File(file);
  if (writtenHash !== hash) {
    throw new Error("WRITE HASH MISMATCH（写入后哈希校验失败）");
  }
  return { absolutePath: file, sha256: writtenHash, writeOnceVerified: true };
}

/** 重新读取文件并计算 SHA-256（独立校验，不依赖写入时返回的 hash）。 */
export function rehashFile(absolutePath: string): string {
  return sha256File(absolutePath);
}

export function buildRawFileName(
  edition: string,
  dataflow: string,
  indicator: string,
  contentHash: string
): string {
  const df = dataflow.replace(/[^A-Za-z0-9]/g, "-");
  return `weo-${edition}-${df}-${indicator}-${contentHash}.json`;
}

export function byteLengthOf(content: string | Buffer): number {
  return typeof content === "string" ? Buffer.byteLength(content, "utf-8") : content.length;
}

export function fileExists(p: string): boolean {
  return existsSync(p);
}

export function fileSize(p: string): number {
  return statSync(p).size;
}
