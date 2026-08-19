import { create } from "zustand";
import type { AnalysisConfig } from "./models/analysis";
import type { HistoricalEvent } from "./models/event";
import type { ScoreDB } from "./services/scoringService";
import { getScoreDB } from "./services/scoringService";
import { dataProvider } from "./services/dataService";
import { DEFAULT_WEIGHTS, DIMENSION_IDS } from "./config";
import { loadConfig, saveConfig } from "./utils/storage";
import { normalizeWeights, sanitizeConfig } from "./utils/validation";
import fixtureRaw from "./data/real/pilotDataset.json";
import realRaw from "./data/real/realDataset.json";

/**
 * 数据集模式（Phase 8.3，逻辑隔离）：
 * - "mock"：使用确定性模拟数据（src/data/indicators.ts 等），默认；
 * - "fixturePilot"：合成 WDI 结构样本，离线测试 Provider/管线（pilotDataset.json）；
 * - "realPilot"：从 World Bank 官方接口实际抓取的真实数据（realDataset.json）。
 *
 * 三种模式物理 + 逻辑隔离，禁止 hybrid；浏览器端不联网、不执行 node:fs。
 * fixturePilot 与 realPilot 各自预生成 JSON，由 Node 管线（esbuild 打包 TS）生成。
 */
export type DatasetMode = "mock" | "fixturePilot" | "realPilot";

/** 真实/合成 Pilot 允许的两种标准化模式（禁用 globalPeers/regional/development） */
export const PILOT_COMPARISON_MODES = ["historicalSelf", "pilotCrossSection"] as const;

export interface PilotSourceMeta {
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
  /** 原始快照逐指标溯源哈希（manifest.combinedSha256），用于审计与复现 */
  snapshotHash: string | null;
  /** 真实抓取请求 URL（含 country/indicator/date），证明真实调用而非合成 */
  requestUrl: string | null;
}

export interface PilotMeta {
  datasetMode: "fixturePilot" | "realPilot";
  generatedAt: string;
  vintage: string;
  mode: string;
  note: string;
  pilotCountries: { code: string; nameZh?: string; nameEn?: string }[];
  /** 每个指标的来源 / 系列代码 / vintage 元数据（DetailPanel 展示） */
  sources: Record<string, PilotSourceMeta>;
  /** 质量标记统计 */
  qualityFlagsSummary: Record<string, number>;
  /** 落盘的 CuratedDataset：按 (indicator, country, year) 取 observationStatus / vintage / value */
  curated: Record<string, Record<string, Record<number, { status: string; vintage: string; value: number | null }>>>;
  /** 双模式评分库（historicalSelf / pilotCrossSection），供 UI 切换 */
  scoreDBByMode: Record<"historicalSelf" | "pilotCrossSection", ScoreDB>;
  /** 覆盖率审计（§16） */
  coverageAudit?: {
    totalRegisteredIndicators: number;
    pilotApprovedIndicators: number;
    validIndicators: number;
    originalWeightCoverage: number;
    effectiveWeightCoverage: number;
    missingDimensions: string[];
    partialDimensions: string[];
  };
}

interface PilotDataset extends PilotMeta {
  conflicts: unknown[];
  breaks: unknown[];
}

const FIXTURE_DATASET = fixtureRaw as unknown as PilotDataset;
const REAL_DATASET = realRaw as unknown as PilotDataset;

const MODE_KEY = "ndc.datasetMode";
const PILOT_MIN_YEAR = 2000;
const PILOT_MAX_YEAR = 2023;

export const DEFAULT_CONFIG: AnalysisConfig = {
  countryCodes: ["CN"],
  startYear: 1950,
  endYear: 2025,
  candlePeriod: 5,
  comparisonMode: "historicalSelf",
  selectedMetric: "composite",
  overlayDimensions: [],
  weights: { ...DEFAULT_WEIGHTS },
  weightPreset: "default",
  showEvents: true,
  showVolume: true,
  showTrend: true,
  showMA: true,
  showJointStateTrack: true,
  showJointStateBackground: false,
  showCapitalFormationTrack: false,
  showAnalysisSummary: false,
  selectedCandleId: null,
};

const PRESETS_KEY = "ndc.presets.v1";

function loadPresets(): Record<string, Record<string, number>> {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, Record<string, number>>;
  } catch {
    return {};
  }
}

function persistPresets(p: Record<string, Record<string, number>>): void {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

interface AppState {
  config: AnalysisConfig;
  db: ScoreDB | null;
  dbLoading: boolean;
  allEvents: HistoricalEvent[];
  presets: Record<string, Record<string, number>>;
  error: string | null;

  datasetMode: DatasetMode;
  pilotMeta: PilotMeta | null;

  init: () => Promise<void>;
  patch: (partial: Partial<AnalysisConfig>) => void;
  setWeights: (weights: Record<string, number>) => void;
  applyPreset: (name: string) => void;
  savePreset: (name: string) => void;
  importConfig: (cfg: Partial<AnalysisConfig>) => void;
  resetConfig: () => void;
  selectCandle: (id: string | null) => void;
  setDatasetMode: (mode: DatasetMode) => void;
}

function mergeConfig(base: AnalysisConfig, loaded: Partial<AnalysisConfig> | null): AnalysisConfig {
  if (!loaded) return base;
  return sanitizeConfig({
    ...base,
    ...loaded,
    weights: normalizeWeights({ ...base.weights, ...(loaded.weights ?? {}) }),
  });
}

function loadMode(): DatasetMode {
  try {
    const v = localStorage.getItem(MODE_KEY);
    if (v === "fixturePilot" || v === "realPilot" || v === "mock") return v;
  } catch {
    /* ignore */
  }
  // 产品默认使用真实数据（realPilot），不再默认模拟数据。
  return "realPilot";
}

/** 取 Pilot 数据集（fixture 或 real）；real 不存在时回退 mock 并带错误提示 */
function loadPilotDataset(mode: "fixturePilot" | "realPilot"): PilotDataset | null {
  if (mode === "realPilot") {
    if (REAL_DATASET && REAL_DATASET.datasetMode === "realPilot") return REAL_DATASET;
    return null;
  }
  if (FIXTURE_DATASET && FIXTURE_DATASET.datasetMode === "fixturePilot") return FIXTURE_DATASET;
  return null;
}

export const useStore = create<AppState>((set, get) => ({
  config: DEFAULT_CONFIG,
  db: null,
  dbLoading: false,
  allEvents: [],
  presets: loadPresets(),
  error: null,
  datasetMode: "mock",
  pilotMeta: null,

  init: async () => {
    const cfg = mergeConfig(DEFAULT_CONFIG, loadConfig());
    set({ config: cfg, dbLoading: true, error: null });
    const mode = loadMode();
    try {
      if (mode === "mock") {
        const db = await getScoreDB(cfg.comparisonMode, cfg.weights);
        const events = await dataProvider.getHistoricalEvents({
          countryCodes: [],
          startYear: 1950,
          endYear: 2025,
        });
        set({ db, allEvents: events, dbLoading: false, datasetMode: "mock", pilotMeta: null });
      } else {
        const ds = loadPilotDataset(mode);
        if (!ds) {
          set({
            dbLoading: false,
            datasetMode: "mock",
            pilotMeta: null,
            error: `未找到 ${mode} 数据集，已回退模拟模式`,
          });
          return;
        }
        get().setDatasetMode(mode);
      }
    } catch (e) {
      set({ dbLoading: false, error: e instanceof Error ? e.message : "数据加载失败" });
    }
  },

  patch: (partial) => {
    const prev = get().config;
    const next = sanitizeConfig({ ...prev, ...partial });
    set({ config: next });
    saveConfig(next);

    const mode = get().datasetMode;
    if (mode === "mock") {
      // mock 模式：comparisonMode / weights 变化 → 重载 ScoreDB
      if (partial.comparisonMode || partial.weights) {
        set({ dbLoading: true });
        getScoreDB(next.comparisonMode, next.weights)
          .then((db) => set({ db, dbLoading: false }))
          .catch(() => set({ dbLoading: false }));
      }
    } else {
      // Pilot 模式：权重锁定；comparisonMode 在两种 Pilot 模式间切换 → 切 scoreDB（不重算、不 hybrid）
      if (partial.comparisonMode && get().pilotMeta) {
        const db = get().pilotMeta!.scoreDBByMode[next.comparisonMode as "historicalSelf" | "pilotCrossSection"];
        if (db) set({ db, dbLoading: false });
      }
    }
  },

  setWeights: (weights) => {
    // Pilot 模式权重锁定（真实数据不得为了"合理"调权重，§14）
    if (get().datasetMode !== "mock") return;
    const normalized = normalizeWeights(weights);
    get().patch({ weights: normalized, weightPreset: "custom" });
  },

  applyPreset: (name) => {
    if (get().datasetMode !== "mock") return;
    const { presets } = get();
    if (name === "default") get().patch({ weights: { ...DEFAULT_WEIGHTS }, weightPreset: "default" });
    else if (name === "equal") {
      const eq: Record<string, number> = {};
      for (const d of DIMENSION_IDS) eq[d] = 1;
      get().patch({ weights: eq, weightPreset: "equal" });
    } else if (presets[name]) {
      get().patch({ weights: { ...presets[name] }, weightPreset: name });
    }
  },

  savePreset: (name) => {
    if (get().datasetMode !== "mock") return;
    const { presets, config } = get();
    const next = { ...presets, [name]: { ...config.weights } };
    persistPresets(next);
    set({ presets: next });
    get().patch({ weightPreset: name });
  },

  importConfig: (cfg) => {
    get().patch(cfg as Partial<AnalysisConfig>);
  },

  resetConfig: () => {
    get().patch({
      countryCodes: ["CN"],
      startYear: 1950,
      endYear: 2025,
      candlePeriod: 5,
      comparisonMode: "historicalSelf",
      selectedMetric: "composite",
      overlayDimensions: [],
      weights: { ...DEFAULT_WEIGHTS },
      weightPreset: "default",
      showEvents: true,
      showVolume: true,
      showTrend: true,
      showMA: true,
      showJointStateTrack: true,
      showJointStateBackground: false,
      showCapitalFormationTrack: false,
      showAnalysisSummary: false,
      selectedCandleId: null,
    });
  },

  selectCandle: (id) => {
    set({ config: { ...get().config, selectedCandleId: id } });
  },

  setDatasetMode: (mode) => {
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      /* ignore */
    }
    if (mode === "mock") {
      set({ datasetMode: "mock", pilotMeta: null });
      const cfg = get().config;
      set({ dbLoading: true });
      getScoreDB(cfg.comparisonMode, cfg.weights)
        .then((db) => set({ db, dbLoading: false }))
        .catch(() => set({ dbLoading: false }));
      return;
    }

    const ds = loadPilotDataset(mode);
    if (!ds) {
      set({ dbLoading: false, error: `未找到 ${mode} 数据集，已回退模拟模式` });
      return;
    }
    const pilotCountries = ds.pilotCountries.map((c) => c.code);
    const cur = get().config;
    const kept = cur.countryCodes.filter((c) => pilotCountries.includes(c));
    const countryCodes = kept.length ? kept : ["CHN"];
    // Pilot 模式：强制锁定 comparisonMode 为两种 Pilot 模式之一（默认 historicalSelf），锁年份
    const comparisonMode = PILOT_COMPARISON_MODES.includes(
      cur.comparisonMode as (typeof PILOT_COMPARISON_MODES)[number]
    )
      ? (cur.comparisonMode as "historicalSelf" | "pilotCrossSection")
      : "historicalSelf";
    const next = sanitizeConfig({
      ...cur,
      countryCodes,
      startYear: Math.min(Math.max(cur.startYear, PILOT_MIN_YEAR), PILOT_MAX_YEAR),
      endYear: Math.min(Math.max(cur.endYear, PILOT_MIN_YEAR), PILOT_MAX_YEAR),
      comparisonMode,
    });
    const db = ds.scoreDBByMode[comparisonMode];
    set({
      datasetMode: mode,
      pilotMeta: { ...ds },
      config: next,
      db,
      dbLoading: false,
      error: null,
    });
  },
}));

// 自动化验收（E2E）测试钩子
declare global {
  interface Window {
    __NDC_E2E__?: boolean;
    __ndcStore?: typeof useStore;
  }
}
if (typeof window !== "undefined" && window.__NDC_E2E__) {
  window.__ndcStore = useStore;
}
