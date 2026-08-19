import type { DevelopmentCandle } from "../models/candle";
import { DIMENSION_MAP, REGIME_META, CONFIDENCE_META } from "../config";

function dimName(id: string): string {
  return DIMENSION_MAP[id]?.shortName ?? id;
}

/**
 * 基于可观察数据生成阶段结论文本（规则模板，非大模型）。
 * 每句话对应 Open/Close、波动、维度贡献、事件或数据质量，避免出现空洞套话。
 */
export function generateStageNote(c: DevelopmentCandle): string {
  const delta = c.close - c.open;
  const deltaStr = (delta >= 0 ? "+" : "") + delta.toFixed(1);
  const trendWord =
    c.trend === "strongExpansion" || c.trend === "expansion"
      ? "明显上升"
      : c.trend === "contraction" || c.trend === "strongContraction"
      ? "明显下降"
      : "震荡整理";
  const regime = REGIME_META[c.regime]?.label ?? c.regime;
  const volRange = (c.high - c.low).toFixed(1);

  const pos = c.contributions
    .filter((x) => x.direction === "positive")
    .sort((a, b) => b.contribution - a.contribution);
  const neg = c.contributions
    .filter((x) => x.direction === "negative")
    .sort((a, b) => a.contribution - b.contribution);

  const topPos = pos.slice(0, 2).map((x) => dimName(x.dimension));
  const topNeg = neg.slice(0, 2).map((x) => dimName(x.dimension));

  const sentences: string[] = [];
  sentences.push(
    `该阶段（${c.startYear}–${c.endYear}）综合发展指数${trendWord}（${deltaStr}，区间波动 ${volRange}），整体处于「${regime}」阶段。`
  );

  if (topPos.length > 0) {
    sentences.push(`主要正向动力来自${topPos.join("、")}。`);
  }
  if (topNeg.length > 0) {
    sentences.push(`主要拖累来自${topNeg}。`);
  }

  if (c.events.length > 0) {
    const titles = c.events
      .slice()
      .sort((a, b) => a.year - b.year)
      .map((e) => `${e.year} ${e.title}`)
      .slice(0, 3)
      .join("；");
    sentences.push(`期间记录关键事件：${titles}。`);
  }

  const confLabel = CONFIDENCE_META[c.confidence]?.label ?? c.confidence;
  if (c.dataCoverage < 0.85 || c.confidence === "low" || c.confidence === "mediumLow") {
    sentences.push(
      `由于数据覆盖率约 ${(c.dataCoverage * 100).toFixed(0)}% 且置信度为「${confLabel}」，本阶段结论应视为参考而非定论。`
    );
  } else {
    sentences.push(`数据覆盖率约 ${(c.dataCoverage * 100).toFixed(0)}%，置信度「${confLabel}」。`);
  }

  return sentences.join("");
}

/** 基于维度得分与贡献生成风险提示（每句对应可观察数据） */
export function generateRisks(c: DevelopmentCandle): string[] {
  const risks: string[] = [];
  const s = c.dimensionScores;
  const neg = c.contributions
    .filter((x) => x.direction === "negative")
    .sort((a, b) => a.contribution - b.contribution);

  for (const n of neg.slice(0, 2)) {
    risks.push(
      `${dimName(n.dimension)}对本阶段形成拖累（贡献 ${n.contribution.toFixed(1)}），需关注其结构性风险。`
    );
  }

  if ((s.economy ?? 0) - (s.socialDevelopment ?? 0) > 10) {
    risks.push("经济增长明显快于社会公平改善，结构分化值得关注。");
  }
  if ((s.fiscalFinance ?? 100) < 45) {
    risks.push("财政与债务稳健性偏弱，需警惕债务驱动增长。");
  }
  if ((s.populationHumanCapital ?? 100) < 45) {
    risks.push("人口结构与人力资本承压，长期潜力受限。");
  }
  if ((s.externalSecurity ?? 100) < 45) {
    risks.push("外部安全环境偏紧，受地缘或制裁冲击概率上升。");
  }
  if ((s.technologyInnovation ?? 100) < 45) {
    risks.push("科技投入向生产率转化不足，长期潜力受限。");
  }
  if (c.dataCoverage < 0.85) {
    risks.push(
      `本阶段数据覆盖率约 ${(c.dataCoverage * 100).toFixed(0)}%，存在缺失维度，结论置信度有限。`
    );
  }
  return risks;
}
