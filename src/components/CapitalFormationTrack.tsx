/**
 * Phase 14 — 资本形成按需研究轨道（ECharts 系列构造器，纯函数，无副作用）。
 *
 * 设计（Phase 13 方案 A + B 采纳，D 容器）：
 *   - 主表达：连续值折线（1 年=真实年度固定资本形成率；5/10 年=窗口均值）。
 *   - 轻量上下文：最小—最大范围带（custom 细带）+ 本国历史中位数参考线（markLine）
 *     + 本国历史 high/low 区间（markArea，极淡）。
 *   - 中性配色（青绿 #7fd1c4），不使用红绿优劣语义。
 *
 * 边界：
 *   - 不绘制资本形成 OHLC 蜡烛（方案 C 已否决）。
 *   - 不编码 I1–I4 为轨道（仅展示层，I 状态不作为轨道）。
 *   - 不进入正式 Close / 评分 / 排名 / K 线。
 */
import type { CapitalFormationCell } from "../services/phase14/capitalFormationDisplay";

const TRACK_COLOR = "#7fd1c4";

export interface CapitalTrackSeries {
  name: string;
  type: string;
  data: any[];
  xAxisIndex: number;
  yAxisIndex: number;
  z?: number;
  silent?: boolean;
  renderItem?: (params: any, api: any) => any;
  showSymbol?: boolean;
  symbolSize?: number;
  lineStyle?: Record<string, unknown>;
  markLine?: Record<string, unknown>;
  markArea?: Record<string, unknown>;
  itemStyle?: Record<string, unknown>;
}

/**
 * 构造资本形成轨道的 ECharts series 数组（范围带 + 主折线 + 中位数/区间标注）。
 * @param cells 与蜡烛顺序一一对应的展示单元
 * @param xAxisIndex 该轨道所在 grid 的 xAxis 索引
 * @param yAxisIndex 该轨道所在 grid 的 yAxis 索引
 */
export function buildCapitalFormationTrackSeries(
  cells: CapitalFormationCell[],
  xAxisIndex: number,
  yAxisIndex: number,
): CapitalTrackSeries[] {
  const rangeData = cells.map((cell, i) => {
    const minV = cell.available ? (cell.kind === "annual" ? cell.share! : cell.min!) : NaN;
    const maxV = cell.available ? (cell.kind === "annual" ? cell.share! : cell.max!) : NaN;
    return [i, minV, maxV];
  });

  const rangeSeries: CapitalTrackSeries = {
    name: "资本形成区间",
    type: "custom",
    data: rangeData,
    xAxisIndex,
    yAxisIndex,
    z: 1,
    silent: true,
    renderItem: (params: any, api: any) => {
      const i = params.dataIndex;
      const cell = cells[i];
      if (!cell || !cell.available) return { type: "group", children: [] } as any;
      const minV = cell.kind === "annual" ? cell.share! : cell.min!;
      const maxV = cell.kind === "annual" ? cell.share! : cell.max!;
      const xPx = api.coord([i, minV])[0];
      const yTop = api.coord([i, maxV])[1];
      const yBot = api.coord([i, minV])[1];
      const colW = api.size([1, 0])[0] * 0.5;
      return {
        type: "rect",
        shape: { x: xPx - colW / 2, y: yTop, width: colW, height: Math.max(yBot - yTop, 1) },
        style: { fill: TRACK_COLOR, opacity: 0.12 },
      } as any;
    },
  };

  const lineData = cells.map((cell) =>
    cell.available ? (cell.kind === "annual" ? cell.share! : cell.mean!) : NaN,
  );
  const firstCell = cells.find((c) => c.available);
  const median = firstCell?.median;
  const histLow = firstCell?.histLow;
  const histHigh = firstCell?.histHigh;

  const markLine =
    typeof median === "number"
      ? {
          silent: true,
          symbol: "none",
          lineStyle: { color: "#c9d4e0", width: 1, type: "dashed", opacity: 0.7 },
          label: {
            color: "#c9d4e0",
            fontSize: 9,
            formatter: `本国中位数 ${median.toFixed(2)}%`,
          },
          data: [{ yAxis: median }],
        }
      : undefined;

  const markArea =
    typeof histLow === "number" && typeof histHigh === "number"
      ? {
          silent: true,
          itemStyle: { color: "#7fd1c4", opacity: 0.05 },
          data: [[{ yAxis: histLow }, { yAxis: histHigh }]],
        }
      : undefined;

  const lineSeries: CapitalTrackSeries = {
    name: "固定资本形成占GDP",
    type: "line",
    data: lineData,
    xAxisIndex,
    yAxisIndex,
    z: 2,
    showSymbol: true,
    symbolSize: 4,
    lineStyle: { width: 1.5, color: TRACK_COLOR },
    itemStyle: { color: TRACK_COLOR },
    markLine,
    markArea,
  };

  return [rangeSeries, lineSeries];
}

/**
 * 构造 Tooltip 中「资本形成」展示块（仅 hover 解释层）。
 * 不显示 I1–I4、不进入正式 OHLC，固定追加永久边界说明。
 */
export function capitalFormationTooltipLines(cell: CapitalFormationCell | undefined): string[] {
  const lines: string[] = [];
  if (!cell || !cell.available) {
    lines.push("固定资本形成：不可用（该年份/窗口无 Phase 12 真实数据）");
    lines.push("提示：固定资本形成占 GDP 是结构性比例，不是资本回报率/投资效率；高≠更好，低≠不足。");
    return lines;
  }
  // 同期探索状态（I1–I4）分布：仅作中性类别计数，不编码优劣、非风险等级。
  const iStateLine = cell.iStateCounts
    ? `同期探索状态分布（仅类别计数，非风险等级）：I1 ${cell.iStateCounts.I1} · I2 ${cell.iStateCounts.I2} · I3 ${cell.iStateCounts.I3} · I4 ${cell.iStateCounts.I4}`
    : null;
  lines.push("固定资本形成占 GDP（展示层，真实 WDI 数据）：");
  if (cell.kind === "annual") {
    lines.push(`年度值：${cell.share!.toFixed(2)}%`);
    lines.push(`本国历史中位数：${cell.median!.toFixed(2)}%`);
    const diff = cell.share! - cell.median!;
    lines.push(`相对中位数：${diff >= 0 ? "高于" : "低于"} ${Math.abs(diff).toFixed(2)} pp（仅结构上下文）`);
    if (iStateLine) lines.push(iStateLine);
  } else {
    lines.push(`窗口均值：${cell.mean!.toFixed(2)}%`);
    lines.push(`窗口区间（最小—最大）：${cell.min!.toFixed(1)}–${cell.max!.toFixed(1)}%`);
    lines.push(`起止：${cell.startShare!.toFixed(1)}→${cell.endShare!.toFixed(1)}（${cell.changePp! >= 0 ? "+" : ""}${cell.changePp!.toFixed(1)} pp）`);
    lines.push(`高于中位数年：${cell.highYearCount}／低于：${cell.lowYearCount}（共 ${cell.recordCount} 年）`);
    lines.push(`中位数穿越：${cell.medianCrossingCount} 次　主导区间：${cell.dominantBand}`);
    if (iStateLine) lines.push(iStateLine);
  }
  lines.push(`本国历史区间：${cell.histLow!.toFixed(1)}–${cell.histHigh!.toFixed(1)}%`);
  lines.push("提示：固定资本形成占 GDP 是结构性比例，不是资本回报率/投资效率；高≠更好，低≠不足。");
  return lines;
}
