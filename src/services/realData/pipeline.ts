import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type {
  DataRequest,
  SeriesBreak,
  SourceConflictRecord,
  DataPipelineRun,
} from "../../data/real/types";
import type { ComparisonMode, CandlePeriod } from "../../models/analysis";
import { INDICATOR_REGISTRY_MAP } from "../../data/real/indicatorRegistry";
import { WorldBankProvider } from "./worldBankProvider";
import { stageObservations } from "./staging";
import { curate, type CuratedDataset } from "./curation";
import { buildRealScoreDB } from "./realScoring";
import { startRun, finishRun } from "./runLog";
import { buildCandles } from "../candleService";
import type { DevelopmentCandle } from "../../models/candle";
import type { ScoreDB } from "../scoringService";
import { DEFAULT_WEIGHTS } from "../../config";

export interface RealPipelineOptions {
  mode: ComparisonMode;
  weights?: Record<string, number>;
  snapshotRoot: string;
  allowNetwork?: boolean;
  vintage?: string;
  gitCommit?: string;
  /** 年份周期（K 线窗口） */
  period?: number;
  startYear?: number;
  endYear?: number;
  /** 是否把 curated / candles 落盘到 data/curated */
  writeArtifacts?: boolean;
  /** 真实抓取时是否请求全部国家（country=all），仅 fetch 阶段使用 */
  fetchAllCountries?: boolean;
}

export interface RealPipelineResult {
  dataset: CuratedDataset;
  scoreDB: ScoreDB;
  candles: Record<string, DevelopmentCandle[]>;
  conflicts: SourceConflictRecord[];
  breaks: SeriesBreak[];
  run: DataPipelineRun;
  warnings: string[];
}

/** 简易断点扫描：同国同指标相邻年相对变化 > 100% 且非边界，登记候选断点（type=unknown，待人工确认） */
function detectBreaks(dataset: CuratedDataset): SeriesBreak[] {
  const breaks: SeriesBreak[] = [];
  for (const indId of Object.keys(dataset)) {
    for (const code of Object.keys(dataset[indId])) {
      const byYear = dataset[indId][code];
      const years = Object.keys(byYear)
        .map(Number)
        .sort((a, b) => a - b);
      for (let i = 1; i < years.length; i++) {
        const prev = byYear[years[i - 1]].value;
        const cur = byYear[years[i]].value;
        if (prev != null && cur != null && prev !== 0) {
          const rel = Math.abs(cur - prev) / Math.abs(prev);
          if (rel > 1.0) {
            breaks.push({
              indicatorId: indId,
              countryCode: code,
              year: years[i],
              type: "unknown",
              description: `自动检测：相邻年相对变化 ${(rel * 100).toFixed(0)}%（待人工确认是否口径/定义变化）`,
              source: "auto-detect",
            });
          }
        }
      }
    }
  }
  return breaks;
}

/**
 * 真实数据 dry-run 全链路：
 * Registry → Provider(fetch) → raw snapshot → hash → parser → staged → curated
 * → normalization → score → candle → UI（落盘 artifacts）。
 * 不跳过 raw snapshot；不联网（allowNetwork=false 时仅读 fixture）。
 */
export async function runRealPipeline(
  request: DataRequest,
  opts: RealPipelineOptions
): Promise<RealPipelineResult> {
  const period = (opts.period ?? 5) as CandlePeriod;
  const startYear = opts.startYear ?? request.startYear;
  const endYear = opts.endYear ?? request.endYear;
  const weights = opts.weights ?? DEFAULT_WEIGHTS;
  const mode = opts.mode;

  const run = startRun(
    "data:curate:pilot",
    opts.gitCommit ?? "unknown"
  );

  const provider = new WorldBankProvider({
    snapshotRoot: opts.snapshotRoot,
    allowNetwork: opts.allowNetwork ?? false,
    vintage: opts.vintage,
    fetchAllCountries: opts.fetchAllCountries ?? false,
  });

  const warnings: string[] = [];

  // 校验请求中的指标注册表条目
  for (const indicatorId of request.indicatorIds) {
    const entry = INDICATOR_REGISTRY_MAP[indicatorId];
    if (!entry) {
      warnings.push(`指标 ${indicatorId} 未在注册表，跳过`);
      continue;
    }
    const valErrs = await provider.validateRegistryEntry(entry);
    if (valErrs.length) warnings.push(...valErrs);
  }

  // 一次性抓取全部指标（fetch 内部按 request.indicatorIds 分别读快照）
  const fetchRes = await provider.fetch(request);
  warnings.push(...fetchRes.warnings);

  // staging：每条观测按"自身指标"注册表条目做单位/国家校验（避免跨指标误判 unit_mismatch）
  const { staged: allStaged, warnings: sw } = stageObservations(fetchRes.observations, INDICATOR_REGISTRY_MAP);
  warnings.push(...sw);

  const { dataset, conflicts } = curate(allStaged, INDICATOR_REGISTRY_MAP);
  const breaks = detectBreaks(dataset);
  const scoreDB = buildRealScoreDB(dataset, mode, weights);
  const candles: Record<string, DevelopmentCandle[]> = {};
  for (const code of Object.keys(scoreDB.byCountry)) {
    candles[code] = buildCandles({
      db: scoreDB,
      code,
      period,
      startYear,
      endYear,
      metric: "composite",
      weights,
      events: [],
    });
  }

  // 落盘 curated / candles（可选）
  if (opts.writeArtifacts) {
    const outDir = join("data", "curated", mode);
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, "curated.json"), JSON.stringify(dataset, null, 2));
    writeFileSync(join(outDir, "candles.json"), JSON.stringify(candles, null, 2));
    run.inputs.push(`snapshotRoot=${opts.snapshotRoot}`);
    run.outputs.push(
      join(outDir, "curated.json"),
      join(outDir, "candles.json")
    );
  }

  const updatedRun = finishRun(run, {
    warnings,
    errors: [],
    status: warnings.length ? "partial" : "success",
  });

  return { dataset, scoreDB, candles, conflicts, breaks, run: updatedRun, warnings };
}
