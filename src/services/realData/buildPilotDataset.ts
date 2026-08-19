import type { DataRequest, ScoreCoverageAudit, PilotDatasetMode } from "../../data/real/types";
import type { ScoreDB } from "../../services/scoringService";
import type { CuratedDataset } from "./curation";
import { runRealPipeline } from "./pipeline";
import { buildRealScoreDB } from "./realScoring";
import { getApprovedIndicators, INDICATOR_REGISTRY, INDICATOR_REGISTRY_MAP } from "../../data/real";
import { SOURCE_REGISTRY_MAP } from "../../data/real/sourceRegistry";
import { COUNTRY_REGISTRY_MAP } from "../../data/real/countryRegistry";
import { DIMENSION_IDS, DEFAULT_WEIGHTS } from "../../config";
import type { CandlePeriod } from "../../models/analysis";
import type { DevelopmentCandle } from "../../models/candle";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

export interface BuildPilotOptions {
  datasetMode: "fixturePilot" | "realPilot";
  snapshotRoot: string;
  vintage: string;
  allowNetwork: boolean;
  fetchAllCountries?: boolean;
  gitCommit: string;
  period?: number;
  /** 用于 UI 文案的抓取日（真实模式 = retrievedAt；fixture = vintage） */
  retrievedLabel: string;
}

export interface PilotDatasetOutput {
  datasetMode: "fixturePilot" | "realPilot";
  generatedAt: string;
  vintage: string;
  mode: string;
  note: string;
  pilotCountries: { code: string; nameZh?: string; nameEn?: string }[];
  sources: Record<string, unknown>;
  qualityFlagsSummary: Record<string, number>;
  curated: CuratedDataset;
  scoreDBByMode: Record<"historicalSelf" | "pilotCrossSection", ScoreDB>;
  coverageAudit: ScoreCoverageAudit;
  conflicts: unknown[];
  breaks: unknown[];
  run: unknown;
}

/** 读取已落盘 manifest 的逐指标溯源哈希与请求 URL（供 DetailPanel 展示来源/vintage/hash） */
function readManifestProvenance(snapshotRoot: string, indicatorId: string, vintage: string): {
  snapshotHash?: string;
  requestUrl?: string;
} {
  try {
    const mPath = join(snapshotRoot, "WORLD_BANK_WDI", indicatorId, vintage, "manifest.json");
    if (!existsSync(mPath)) return {};
    const m = JSON.parse(readFileSync(mPath, "utf-8")) as {
      combinedSha256?: string;
      requestUrl?: string;
    };
    return { snapshotHash: m.combinedSha256, requestUrl: m.requestUrl };
  } catch {
    return {};
  }
}

/**
 * 覆盖率审计（Phase 8.10.2A 明确口径，公式不得为让数字好看而改变）：
 *
 * originalWeightCoverage（Pilot 指标范围权重覆盖率）
 *   = Σ_{d: 该维度 ≥1 个 approved 指标有有效观测} W(d)  ÷  Σ_{全部维度} W(d)
 *
 * effectiveWeightCoverage（实际有效观测权重覆盖率）
 *   = Σ_{d: 该维度 ≥1 个 approved 指标有有效观测} W(d) × (该维度有效指标数 / 该维度注册指标数)
 *     ÷  Σ_{全部维度} W(d)
 *
 * 二者是同一冻结快照上的两个正交视角，不是前后阶段变化（禁止写作 "0.47 → 0.257"）。
 * 另派生：registryCoverage / pilotScopeCoverage / observationCoverage（见 types.ts）。
 */
function computeCoverageAudit(dataset: CuratedDataset): ScoreCoverageAudit {
  const totalRegistered = INDICATOR_REGISTRY.length;
  const approved = getApprovedIndicators();
  const pilotApproved = approved.length;
  const approvedIds = new Set(approved.map((i) => i.id));

  // 每个维度的"注册指标数"与"有效指标数（≥1 个非 null 点）"
  const registeredByDim: Record<string, number> = {};
  const validByDim: Record<string, number> = {};
  for (const dim of DIMENSION_IDS) {
    registeredByDim[dim] = 0;
    validByDim[dim] = 0;
  }
  for (const ind of INDICATOR_REGISTRY) {
    if (registeredByDim[ind.dimension] === undefined) continue;
    registeredByDim[ind.dimension]++;
  }

  const validApproved = new Set<string>();
  let totalObs = 0;
  let validObs = 0;
  for (const indId of Object.keys(dataset)) {
    if (!approvedIds.has(indId)) continue;
    const byCountry = dataset[indId];
    let hasValue = false;
    for (const code of Object.keys(byCountry)) {
      for (const y of Object.keys(byCountry[code])) {
        totalObs++;
        const v = byCountry[code][Number(y)].value;
        if (v != null) {
          validObs++;
          hasValue = true;
        }
      }
    }
    if (hasValue) {
      validApproved.add(indId);
      const dim = INDICATOR_REGISTRY_MAP[indId]?.dimension;
      if (dim) validByDim[dim] = (validByDim[dim] ?? 0) + 1;
    }
  }

  let totalWeight = 0;
  let presentWeight = 0;
  let effWeight = 0;
  const missingDimensions: string[] = [];
  const partialDimensions: string[] = [];
  const completeDimensions: string[] = [];
  for (const dim of DIMENSION_IDS) {
    const w = DEFAULT_WEIGHTS[dim] ?? 0;
    totalWeight += w;
    const reg = registeredByDim[dim] ?? 0;
    const valid = validByDim[dim] ?? 0;
    if (valid > 0) {
      presentWeight += w;
      // 指标级覆盖率（该维度有效指标 / 该维度注册指标），按权重计入
      effWeight += w * (reg > 0 ? valid / reg : 0);
      if (reg > valid) partialDimensions.push(dim);
      else completeDimensions.push(dim); // reg === valid 且 valid>0 → 该维度全部注册指标均有有效观测
    } else {
      missingDimensions.push(dim);
    }
  }

  return {
    totalRegisteredIndicators: totalRegistered,
    pilotApprovedIndicators: pilotApproved,
    validIndicators: validApproved.size,
    originalWeightCoverage: totalWeight ? presentWeight / totalWeight : 0,
    effectiveWeightCoverage: totalWeight ? effWeight / totalWeight : 0,
    missingDimensions,
    partialDimensions,
    completeDimensions,
    registryCoverage: totalRegistered ? pilotApproved / totalRegistered : 0,
    pilotScopeCoverage: pilotApproved ? validApproved.size / pilotApproved : 0,
    observationCoverage: totalObs ? validObs / totalObs : 0,
  };
}

/**
 * 统一构建 Pilot 数据集（fixture 或 real）：
 * - 一次 runRealPipeline(historicalSelf) 得到 curated dataset + run 日志；
 * - pilotCrossSection 评分库由同一 curated dataset 重建（复用 Phase 6 冻结语义，不引入第二种定义）；
 * - 计算来源元数据、质量标记摘要、覆盖率审计；
 * - 产出 PilotDatasetOutput（scoreDBByMode），供 UI 加载（浏览器端不联网、不 node:fs）。
 */
export async function buildPilotDataset(
  req: DataRequest,
  opts: BuildPilotOptions
): Promise<PilotDatasetOutput> {
  const period = (opts.period ?? 5) as CandlePeriod;
  const weights = DEFAULT_WEIGHTS;

  const resHist = await runRealPipeline(req, {
    mode: "historicalSelf",
    snapshotRoot: opts.snapshotRoot,
    vintage: opts.vintage,
    allowNetwork: opts.allowNetwork,
    fetchAllCountries: opts.fetchAllCountries,
    period,
    writeArtifacts: false,
    gitCommit: opts.gitCommit,
  });

  const dataset = resHist.dataset;
  const scoreDBHist = resHist.scoreDB;
  const scoreDBCross = buildRealScoreDB(dataset, "pilotCrossSection", weights);

  // 来源元数据
  const sources: Record<string, unknown> = {};
  for (const ind of getApprovedIndicators()) {
    const srcId = ind.sourcePriority[0];
    const prov = readManifestProvenance(opts.snapshotRoot, ind.id, opts.vintage);
    sources[ind.id] = {
      indicatorId: ind.id,
      displayNameZh: ind.displayNameZh,
      displayNameEn: ind.displayNameEn,
      unit: ind.unit,
      direction: ind.direction,
      sourceId: srcId,
      sourceName: SOURCE_REGISTRY_MAP[srcId]?.name ?? srcId,
      seriesCode: ind.sourceSeriesCodes[srcId],
      vintage: opts.vintage,
      url: SOURCE_REGISTRY_MAP[srcId]?.baseUrl ?? null,
      license: SOURCE_REGISTRY_MAP[srcId]?.license ?? null,
      snapshotHash: prov.snapshotHash ?? null,
      requestUrl: prov.requestUrl ?? null,
    };
  }

  // 质量标记摘要
  const qualityFlagsSummary: Record<string, number> = {};
  for (const indId of Object.keys(dataset)) {
    const byCountry = dataset[indId];
    for (const code of Object.keys(byCountry)) {
      for (const y of Object.keys(byCountry[code])) {
        const pt = byCountry[code][Number(y)];
        if (pt.status === "missing") qualityFlagsSummary["missing"] = (qualityFlagsSummary["missing"] ?? 0) + 1;
        for (const f of pt.qualityFlags) {
          const key = f.startsWith("wdi_obs_status") ? "wdi_obs_status" : f.split(":")[0];
          qualityFlagsSummary[key] = (qualityFlagsSummary[key] ?? 0) + 1;
        }
      }
    }
  }

  const coverageAudit = computeCoverageAudit(dataset);

  return {
    datasetMode: opts.datasetMode,
    generatedAt: new Date().toISOString(),
    vintage: opts.vintage,
    mode: "historicalSelf",
    note:
      opts.datasetMode === "realPilot"
        ? "World Bank 官方接口真实抓取。仅含四个试点国家、六个指标、三个部分维度，得分为「三维度不完整真实数据 Pilot 得分」，不代表完整国家发展指数、全球排名或政策评价。"
        : "合成 WDI fixture dry-run 输出，非权威数据；禁止用于任何真实排名、评价或对外发布。",
    pilotCountries: req.countryCodes.map((c) => ({
      code: c,
      nameZh: COUNTRY_REGISTRY_MAP[c]?.nameZh,
      nameEn: COUNTRY_REGISTRY_MAP[c]?.nameEn,
    })),
    sources,
    qualityFlagsSummary,
    curated: dataset,
    scoreDBByMode: { historicalSelf: scoreDBHist, pilotCrossSection: scoreDBCross },
    coverageAudit,
    conflicts: resHist.conflicts,
    breaks: resHist.breaks,
    run: resHist.run,
  };
}
