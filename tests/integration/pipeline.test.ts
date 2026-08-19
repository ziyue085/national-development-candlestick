import { describe, it, expect, beforeAll } from "vitest";
import { getScoreDB, getYearScore } from "../../src/services/scoringService";
import { buildCandles } from "../../src/services/candleService";
import { computeLatentDimensionScores } from "../../src/data/mockDataGenerator";
import { DEFAULT_WEIGHTS, DIMENSION_IDS } from "../../src/config";
import { COUNTRIES } from "../../src/data/countries";
import { EVENTS } from "../../src/data/events";

const TARGETS = ["CN", "US", "RU", "IN"] as const;

describe("完整数据流：profile → 原始 → 标准化 → 维度 → 综合 → K线", () => {
  let dbH: Awaited<ReturnType<typeof getScoreDB>>;
  beforeAll(async () => {
    dbH = await getScoreDB("historicalSelf", DEFAULT_WEIGHTS);
  });

  it("各国 5 年 K 线均生成且无 NaN", () => {
    for (const code of TARGETS) {
      const candles = buildCandles({
        db: dbH, code, period: 5, startYear: 1950, endYear: 2025,
        metric: "composite", weights: DEFAULT_WEIGHTS, events: EVENTS.filter((e) => e.countryCode === code),
      });
      expect(candles.length).toBeGreaterThan(0);
      for (const k of candles) {
        for (const v of [k.open, k.close, k.high, k.low, k.volume]) {
          expect(Number.isFinite(v)).toBe(true);
        }
        expect(k.regime).toBeTruthy();
      }
    }
  });

  it("IN（数据稀疏国）早期存在无数据年份，但 K 线不把缺失当 0", () => {
    const ind = buildCandles({ db: dbH, code: "IN", period: 5, startYear: 1950, endYear: 2025, metric: "composite", weights: DEFAULT_WEIGHTS, events: [] });
    const first = ind[0];
    expect(first.validDataStartYear).toBeGreaterThan(1950);
    expect(first.open).toBeGreaterThan(0);
  });

  it("四模式对同国同年产生不同分数（非全部共用同一分布）", async () => {
    const modes = ["historicalSelf", "globalPeers", "regionalPeers", "developmentPeers"] as const;
    const scores = await Promise.all(modes.map((m) => getScoreDB(m, DEFAULT_WEIGHTS)));
    const at = (i: number) => getYearScore(scores[i], "CN", 1990)?.total ?? -1;
    const vals = modes.map((_, i) => at(i));
    // 至少有两种模式给出不同分数
    expect(new Set(vals.map((v) => v.toFixed(1))).size).toBeGreaterThan(1);
  });
});

describe("重建误差：latent（预设）vs observed（评分器）", () => {
  let dbH: Awaited<ReturnType<typeof getScoreDB>>;
  beforeAll(async () => {
    dbH = await getScoreDB("historicalSelf", DEFAULT_WEIGHTS);
  });

  it("MAE 非零且有界（演示数据不能验证指标体系）", () => {
    const wsum = DIMENSION_IDS.reduce((a, d) => a + DEFAULT_WEIGHTS[d], 0);
    for (const c of COUNTRIES) {
      const latent = computeLatentDimensionScores(c.code);
      const errs: number[] = [];
      for (let y = 1950; y <= 2025; y++) {
        const ls = latent[y];
        const os = getYearScore(dbH, c.code, y);
        if (!ls || !os || os.coverage === 0) continue;
        const latentComp = DIMENSION_IDS.reduce((a, d) => a + (DEFAULT_WEIGHTS[d] / wsum) * (ls[d] ?? 0), 0);
        errs.push(Math.abs(os.total - latentComp));
      }
      const mae = errs.reduce((a, b) => a + b, 0) / (errs.length || 1);
      // 误差非零（证明是生成-评分链路，非真实历史），且有界
      expect(mae).toBeGreaterThan(0);
      expect(mae).toBeLessThan(40);
      console.log(`reconstruction MAE ${c.code}: ${mae.toFixed(2)} (n=${errs.length})`);
    }
  });
});
