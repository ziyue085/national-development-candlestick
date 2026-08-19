import { writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { DataPipelineRun } from "../../data/real/types";
import {
  INDICATOR_REGISTRY_VERSION,
  SOURCE_REGISTRY_VERSION,
  COUNTRY_REGISTRY_VERSION,
} from "../../versioning/componentVersions";
import {
  worldBankProviderVersion,
  parserVersion,
  curatorVersion,
  scoringVersion,
  candleBuilderVersion,
  RUN_LOG_SCHEMA_VERSION,
} from "../../versioning/componentVersions";

const RUNS_DIR = "data/runs";

/** 开始一次运行，创建运行目录并返回初始 run 记录（含全部 9 个 canonical 版本） */
export function startRun(command: string, gitCommit: string | undefined): DataPipelineRun {
  const runId = `run-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  const run: DataPipelineRun = {
    runId,
    startedAt: new Date().toISOString(),
    command,
    gitCommit,
    // canonical 版本 — Phase 8.10.6 冻结
    runLogSchemaVersion: RUN_LOG_SCHEMA_VERSION,
    indicatorRegistryVersion: INDICATOR_REGISTRY_VERSION,
    sourceRegistryVersion: SOURCE_REGISTRY_VERSION,
    countryRegistryVersion: COUNTRY_REGISTRY_VERSION,
    providerVersion: worldBankProviderVersion,
    parserVersion: parserVersion,
    curatorVersion: curatorVersion,
    scoringVersion: scoringVersion,
    candleBuilderVersion: candleBuilderVersion,
    // 运行元数据
    inputs: [],
    outputs: [],
    warnings: [],
    errors: [],
    status: "running",
  };
  const dir = join(RUNS_DIR, runId);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "run.json"), JSON.stringify(run, null, 2));
  return run;
}

/** 更新并落盘运行记录 */
export function finishRun(run: DataPipelineRun, opts: Partial<DataPipelineRun>): DataPipelineRun {
  const updated: DataPipelineRun = { ...run, ...opts, completedAt: new Date().toISOString() };
  const dir = join(RUNS_DIR, updated.runId);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "run.json"), JSON.stringify(updated, null, 2));
  return updated;
}
