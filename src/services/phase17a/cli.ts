/**
 * Phase 17A — CLI 入口（供 scripts/phase17a/fetch-backbone.mjs 通过 esbuild 打包运行）。
 */
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { buildBackbone } from "./buildBackbone";

export async function run(): Promise<void> {
  const REPO_ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
  const RAW_CACHE = process.env.PHASE17A_RAW_CACHE || join(REPO_ROOT, "..", "phase17a-raw-cache");
  const OUT_DIR = join(REPO_ROOT, "data", "phase17a");
  const RETRIEVED_AT = process.env.PHASE17A_RETRIEVED_AT || "2026-07-14";
  const START_YEAR = Number(process.env.PHASE17A_START_YEAR || 1960);
  const END_YEAR = Number(process.env.PHASE17A_END_YEAR || 2024);

  const { result, manifests } = await buildBackbone({
    retrievedAt: RETRIEVED_AT,
    startYear: START_YEAR,
    endYear: END_YEAR,
    rawCacheDir: RAW_CACHE,
    outDir: OUT_DIR,
    writeArtifacts: true,
  });

  console.log("=== Phase 17A 抓取与骨干构建完成 ===");
  console.log("retrievedAt:", result.retrievedAt);
  console.log("rawCacheDir:", RAW_CACHE);
  console.log("有效记录数:", result.recordCount);
  console.log("gate:", result.gate.rating);
  for (const m of manifests) {
    console.log("  manifest", m.indicatorCode, "http", m.httpStatus, "valid", m.recordCount, "sha", m.responseSha256.slice(0, 12));
  }
  console.log("limitations:", result.gate.limitations.length);
  for (const l of result.gate.limitations) console.log("  -", l);
}
