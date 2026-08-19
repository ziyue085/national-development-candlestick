import { useEffect, useMemo, useRef } from "react";
import * as echarts from "echarts";
import { useStore } from "../store";
import { useCandles } from "../hooks/useCandles";
import { buildCandles, computeMA } from "../services/candleService";
import { TREND_META, VOLUME_DIRECTION_META, REGIME_META, CANDLE_COLORS, DIMENSION_MAP } from "../config";
import { downloadFile } from "../services/exportService";
import type { DevelopmentCandle } from "../models/candle";
import { COUNTRIES } from "../data/countries";
import { getCompositeScoreLabel } from "../utils/labels";
import {
  buildJointStateDisplay,
  cellStateCode,
  cellMeta,
  JOINT_STATE_META,
  type JointStateDisplayCell,
} from "../services/jointStateDisplay";
import {
  buildCapitalFormationDisplay,
  resolveChartLayout,
  isCapitalTrackAllowedInMode,
  type CapitalFormationCell,
} from "../services/phase14/capitalFormationDisplay";
import { buildCapitalFormationTrackSeries, capitalFormationTooltipLines } from "./CapitalFormationTrack";
import { JointStateLegend } from "./JointStateLegend";
import { CapitalFormationLegend } from "./CapitalFormationLegend";

const OVERLAY_COLORS = ["#f6c343", "#e15b8c", "#9b8cff", "#6fbf73"];

function candleColor(c: DevelopmentCandle): string {
  if (c.close > c.open) return CANDLE_COLORS.up;
  if (c.close < c.open) return CANDLE_COLORS.down;
  return CANDLE_COLORS.sideways;
}

export function CandlestickChart() {
  const config = useStore((s) => s.config);
  const db = useStore((s) => s.db);
  const datasetMode = useStore((s) => s.datasetMode);
  const allEvents = useStore((s) => s.allEvents);
  const selectCandle = useStore((s) => s.selectCandle);
  const primary = config.countryCodes[0];
  // §七：资本形成轨道（真实 WDI）仅在非 mock 模式显示；用于工具栏提示与隐藏提示。
  const capitalAllowed = isCapitalTrackAllowedInMode(datasetMode);

  const candles = useCandles(primary);

  // 联合状态展示单元：与正式蜡烛按年份对齐，1 年=年度状态，5/10 年=窗口非算术聚合。
  // 完全不参与正式 OHLC / 评分 / 排名计算。
  const jointDisplay = useMemo(
    () => buildJointStateDisplay(primary, candles, config.candlePeriod),
    [primary, candles, config.candlePeriod],
  );

  // 资本形成按需研究轨道：与正式蜡烛按年份对齐，仅展示层（不进入正式数值）。
  const capitalDisplay = useMemo(
    () => buildCapitalFormationDisplay(primary, candles, config.candlePeriod),
    [primary, candles, config.candlePeriod],
  );

  const elRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!elRef.current) return;
    const chart = echarts.init(elRef.current, "dark", { renderer: "canvas" });
    chartRef.current = chart;
    // E2E 验收钩子（仅当 window.__NDC_E2E__ 置位时暴露，不进入正常产物行为）
    if (typeof window !== "undefined" && (window as unknown as { __NDC_E2E__?: boolean }).__NDC_E2E__) {
      (window as unknown as { __ndcChart?: unknown }).__ndcChart = chart;
    }
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(elRef.current);
    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !db) return;
    if (candles.length === 0) {
      chart.clear();
      return;
    }

    const labels = candles.map((c) => `${c.startYear}–${c.endYear}`);
    const kdata = candles.map((c) => ({
      value: [c.open, c.close, c.low, c.high],
      itemStyle: {
        color: candleColor(c),
        color0: candleColor(c),
        borderColor: candleColor(c),
        borderColor0: candleColor(c),
        borderType: c.confidence === "low" || c.confidence === "mediumLow" ? "dashed" : "solid",
      },
      id: c.id,
    }));
    const closes = candles.map((c) => c.close);
    const ma5 = computeMA(closes, 5);
    const ma10 = computeMA(closes, 10);

    const volData = candles.map((c) => ({
      value: c.volume,
      itemStyle: { color: VOLUME_DIRECTION_META[c.volumeDirection].color + "cc" },
    }));

    const eventPts: Array<{ value: [number, number]; symbol: string; itemStyle: object; name: string }> = [];
    candles.forEach((c, i) => {
      c.events.forEach((ev) => {
        eventPts.push({
          value: [i, c.high + 3],
          symbol:
            ev.impact.direction === "negative"
              ? "triangle"
              : ev.impact.direction === "positive"
                ? "circle"
                : "diamond",
          itemStyle: {
            color:
              ev.impact.direction === "negative"
                ? "#e35d6a"
                : ev.impact.direction === "positive"
                  ? "#2ecc71"
                  : "#f6c343",
          },
          name: `${ev.year} ${ev.title}`,
        });
      });
    });

    const series: any[] = [];

    // —— 联合状态背景色带（主图后方，低透明度，z 最低，不改正式 OHLC）——
    if (config.showJointStateBackground) {
      const lo = Math.min(...candles.map((c) => c.low));
      const hi = Math.max(...candles.map((c) => c.high));
      series.push({
        name: "状态背景",
        type: "custom",
        xAxisIndex: 0,
        yAxisIndex: 0,
        z: 0,
        silent: true,
        renderItem: (params: any, api: any) => {
          const i = params.dataIndex;
          const cell = jointDisplay[i];
          const code = cell ? cellStateCode(cell) : null;
          if (!code) return { type: "group", children: [] } as any;
          const meta = cellMeta(code);
          const xPx = api.coord([i, lo])[0];
          const colW = api.size([1, 0])[0] * 0.98;
          const top = api.coord([i, hi])[1];
          const bot = api.coord([i, lo])[1];
          return {
            type: "rect",
            shape: { x: xPx - colW / 2, y: top, width: colW, height: bot - top },
            style: { fill: meta.color, opacity: 0.1 },
          } as any;
        },
        data: candles.map((_, i) => [i, lo]),
      });
    }

    // —— 正式国家发展 K 线（始终基准，z=2 高于背景）——
    series.push({
      name: "国家发展K线",
      type: "candlestick",
      data: kdata,
      xAxisIndex: 0,
      yAxisIndex: 0,
      z: 2,
    });

    if (config.showTrend) {
      series.push({
        name: "发展路径",
        type: "line",
        data: closes,
        xAxisIndex: 0,
        yAxisIndex: 0,
        showSymbol: false,
        lineStyle: { width: 1.5, color: "#cfe4ff", opacity: 0.7 },
        z: 3,
      });
    }
    if (config.showMA) {
      series.push({
        name: "MA5",
        type: "line",
        data: ma5,
        xAxisIndex: 0,
        yAxisIndex: 0,
        showSymbol: false,
        lineStyle: { width: 1, color: "#4ea1ff", opacity: 0.8 },
        z: 4,
      });
      series.push({
        name: "MA10",
        type: "line",
        data: ma10,
        xAxisIndex: 0,
        yAxisIndex: 0,
        showSymbol: false,
        lineStyle: { width: 1, color: "#f6c343", opacity: 0.8 },
        z: 4,
      });
    }

    // 叠加国家（综合 close 线）
    const overlayCodes = config.countryCodes.slice(1, 4);
    overlayCodes.forEach((code, idx) => {
      const evs = allEvents.filter(
        (e) => e.countryCode === code && e.year >= config.startYear && e.year <= config.endYear,
      );
      const cs = buildCandles({
        db,
        code,
        period: config.candlePeriod,
        startYear: config.startYear,
        endYear: config.endYear,
        metric: config.selectedMetric,
        weights: config.weights,
        events: evs,
      });
      const name = COUNTRIES.find((c) => c.code === code)?.name ?? code;
      if (cs.length === candles.length) {
        series.push({
          name: `${name}（综合）`,
          type: "line",
          data: cs.map((c) => c.close),
          xAxisIndex: 0,
          yAxisIndex: 0,
          showSymbol: false,
          lineStyle: { width: 1, color: OVERLAY_COLORS[idx % OVERLAY_COLORS.length], type: "dashed", opacity: 0.85 },
          z: 4,
        });
      }
    });

    if (config.showEvents && eventPts.length > 0) {
      series.push({
        name: "历史事件",
        type: "scatter",
        data: eventPts,
        xAxisIndex: 0,
        yAxisIndex: 0,
        symbolSize: 10,
        z: 5,
      });
    }

    if (config.showVolume) {
      series.push({
        name: "结构变化强度",
        type: "bar",
        data: volData,
        xAxisIndex: 1,
        yAxisIndex: 1,
      });
    }

    // —— 独立联合状态轨道（第三 grid，类别坐标，与正式 OHLC 纵轴完全分离）——
    if (config.showJointStateTrack) {
      series.push({
        name: "联合动能状态",
        type: "custom",
        xAxisIndex: 2,
        yAxisIndex: 2,
        z: 2,
        silent: true,
        renderItem: (params: any, api: any) => {
          const i = params.dataIndex;
          const cell = jointDisplay[i];
          const xPx = api.coord([i, 0])[0];
          const colW = api.size([1, 0])[0] * 0.78;
          const yTop = api.coord([i, 0.85])[1];
          const yBot = api.coord([i, 0.15])[1];
          const code = cell ? cellStateCode(cell) : null;
          if (!code) {
            return {
              type: "group",
              children: [
                {
                  type: "rect",
                  shape: { x: xPx - colW / 2, y: yBot, width: colW, height: yTop - yBot },
                  style: { fill: "#3a4453", opacity: 0.22 },
                },
                {
                  type: "text",
                  style: {
                    text: "N/A",
                    x: xPx,
                    y: (yTop + yBot) / 2,
                    textAlign: "center",
                    textVerticalAlign: "middle",
                    fill: "#6b7686",
                    fontSize: 9,
                  },
                },
              ],
            } as any;
          }
          const meta = cellMeta(code);
          const dash = meta.borderStyle === "dashed" ? [4, 3] : meta.borderStyle === "dotted" ? [1, 3] : [];
          return {
            type: "group",
            children: [
              {
                type: "rect",
                shape: { x: xPx - colW / 2, y: yBot, width: colW, height: yTop - yBot },
                style: {
                  fill: meta.color,
                  opacity: 0.88,
                  stroke: meta.color,
                  lineWidth: 1,
                  lineDash: dash,
                },
              },
              {
                type: "text",
                style: {
                  text: code,
                  x: xPx,
                  y: (yTop + yBot) / 2,
                  textAlign: "center",
                  textVerticalAlign: "middle",
                  fill: "#0e131a",
                  fontSize: 11,
                  fontWeight: "bold",
                },
              },
            ],
          } as any;
        },
        data: candles.map((_, i) => [i, 0]),
      });
    }

    // —— 网格布局（8 组合：主图 + Volume + 联合状态 + 资本形成，随开关动态）——
    // §七：资本形成轨道（真实 WDI）仅允许在真实/合成 Pilot 模式显示；
    // mock 模式下即使开关开启也隐藏，避免真实 WDI 与模拟 K 线无提示并置。
    const hasVol = config.showVolume;
    const hasTrack = config.showJointStateTrack;
    const hasCapital = config.showCapitalFormationTrack && capitalAllowed;

    // 视口宽度用于窄屏轨道高度自适应与告警
    const viewportWidth = elRef.current?.clientWidth ?? 1024;
    const layout = resolveChartLayout({
      showVolume: hasVol,
      showJointStateTrack: hasTrack,
      showCapitalFormationTrack: hasCapital,
      viewportWidth,
    });

    // —— 独立资本形成研究轨道（第四 grid，连续值 + 中位数参考 + high/low 上下文）——
    if (hasCapital) {
      const capBox = layout.trackBoxes.find((t) => t.kind === "capital");
      if (capBox) {
        const capSeries = buildCapitalFormationTrackSeries(capitalDisplay, capBox.index, capBox.index);
        for (const s of capSeries) series.push(s);
      }
    }

    const grids: any[] = layout.grids.map((g) => ({
      left: 48,
      right: 16,
      top: `${g.top}%`,
      height: `${g.height}%`,
    }));

    const xAxes: any[] = [
      {
        type: "category",
        data: labels,
        boundaryGap: true,
        axisLabel: { color: "#8a97a8", fontSize: 10 },
        axisLine: { lineStyle: { color: "#2e3c50" } },
      },
    ];
    for (const g of layout.trackBoxes) {
      xAxes.push({
        type: "category",
        gridIndex: g.index,
        data: labels,
        axisLabel: { show: false },
        axisLine: { lineStyle: { color: "#2e3c50" } },
      });
    }

    const yAxes: any[] = [
      {
        scale: true,
        axisLabel: { color: "#8a97a8", fontSize: 10 },
        splitLine: { lineStyle: { color: "#1b2433" } },
      },
    ];
    for (const g of layout.trackBoxes) {
      if (g.kind === "volume") {
        yAxes.push({
          scale: true,
          gridIndex: g.index,
          axisLabel: { color: "#8a97a8", fontSize: 10 },
          splitLine: { show: false },
        });
      } else if (g.kind === "joint") {
        yAxes.push({
          type: "value",
          min: 0,
          max: 1,
          gridIndex: g.index,
          show: true,
          name: "联合动能",
          nameLocation: "middle",
          nameGap: 34,
          nameTextStyle: { color: "#8a97a8", fontSize: 10 },
          axisLabel: { show: false },
          axisTick: { show: false },
          axisLine: { show: false },
          splitLine: { show: false },
        });
      } else {
        yAxes.push({
          type: "value",
          min: 0,
          scale: true,
          gridIndex: g.index,
          show: true,
          name: "固定资本形成 %GDP",
          nameLocation: "middle",
          nameGap: 42,
          nameTextStyle: { color: "#8a97a8", fontSize: 9 },
          axisLabel: { color: "#8a97a8", fontSize: 9, formatter: "{value}%" },
          axisTick: { show: false },
          axisLine: { show: false },
          splitLine: { lineStyle: { color: "#1b2433", opacity: 0.5 } },
        });
      }
    }

    const xIdxList: number[] = layout.grids.map((g) => g.index);

    const legendNames = series
      .filter(
        (s) =>
          s.name !== "状态背景" &&
          s.name !== "联合动能状态" &&
          s.name !== "资本形成区间" &&
          s.name !== "固定资本形成占GDP",
      )
      .map((s) => s.name);

    const option: any = {
      backgroundColor: "transparent",
      animation: false,
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "cross" },
        formatter: (params: any) => {
          const i = params[0].dataIndex;
          const c = candles[i];
          if (!c) return "";
          const pos = c.contributions.filter((x) => x.direction === "positive").slice(0, 2);
          const neg = c.contributions.filter((x) => x.direction === "negative").slice(0, 2);
          const posStr = pos
            .map((x) => `+${DIMENSION_MAP[x.dimension]?.shortName ?? x.dimension} ${x.contribution.toFixed(1)}`)
            .join("，");
          const negStr = neg
            .map((x) => `-${DIMENSION_MAP[x.dimension]?.shortName ?? x.dimension} ${Math.abs(x.contribution).toFixed(1)}`)
            .join("，");
          const events = c.events.map((e) => `${e.year} ${e.title}`).join("；");
          const gapNote =
            c.validDataStartYear > c.startYear || c.validDataEndYear < c.endYear
              ? `有效数据：${c.validDataStartYear}–${c.validDataEndYear}（含缺失年，未以 0 填充）`
              : "";
          const base = [
            `<b>${c.countryCode}｜${c.startYear}–${c.endYear}</b>`,
            `Open ${c.open.toFixed(1)}　Close ${c.close.toFixed(1)}`,
            `High ${c.high.toFixed(1)}　Low ${c.low.toFixed(1)}`,
            `阶段：${REGIME_META[c.regime].label}`,
            `数据完整度：${Math.round(c.dataCoverage * 100)}%　置信：${c.confidence}`,
            gapNote,
            posStr ? `正向：${posStr}` : "",
            negStr ? `负向：${negStr}` : "",
            events ? `事件：${events}` : "",
          ];

          // —— 联合状态展示块（仅展示/解释层，不显示 shadowOrdinalCode）——
          const cell: JointStateDisplayCell | undefined = jointDisplay[i];
          const jointLines: string[] = [];
          if (!cell || !cell.available) {
            jointLines.push("联合动能状态：不可用（该年份/窗口无 Phase 10B 联合状态）");
          } else if (cell.kind === "annual") {
            const r = cell.record;
            jointLines.push(
              `联合动能状态：${r.stateCode} ${r.stateNameZh} / ${r.stateNameEn}`,
            );
            jointLines.push(`GDP 增长率：${r.gdpGrowth.toFixed(2)}%`);
            jointLines.push(`劳动生产率增长率：${r.laborProductivityGrowth.toFixed(2)}%`);
            if (r.impliedEmploymentGrowth != null) {
              jointLines.push(`隐含就业增长率：${(r.impliedEmploymentGrowth * 100).toFixed(2)}%`);
            }
            jointLines.push(r.interpretation);
          } else {
            const a = cell.aggregation;
            const domName = a.dominantState === "mixed" ? "混合 / mixed" : JOINT_STATE_META[a.dominantState].nameZh;
            jointLines.push(`联合动能状态（窗口聚合）：${a.dominantState} ${domName}`);
            jointLines.push(`窗口：${cell.windowStart}–${cell.windowEnd}　年度数：${a.recordCount}`);
            jointLines.push(
              `构成：A ${a.stateCounts.A} / B ${a.stateCounts.B} / C ${a.stateCounts.C} / D ${a.stateCounts.D}`,
            );
            jointLines.push(
              `含 D 类收缩：${a.containsD ? "是" : "否"}　方向背离年(B+C)：${a.divergenceCount}　窗口内切换：${a.stateChangeCountWithinWindow}`,
            );
            jointLines.push("提示：主导状态仅表示出现最多的类别，不代表窗口内无危机/背离年。");
          }

          const capCell: CapitalFormationCell | undefined = capitalDisplay[i];
          const capLines = capitalFormationTooltipLines(capCell);
          const displayLines = [...jointLines, ...capLines];
          return [...base, ...(displayLines.length ? ["—"] : []), ...displayLines]
            .filter(Boolean)
            .join("<br/>");
        },
      },
      legend: { show: true, top: 4, data: legendNames, textStyle: { color: "#8a97a8", fontSize: 11 } },
      axisPointer: { link: [{ xAxisIndex: "all" }] },
      grid: grids,
      xAxis: xAxes,
      yAxis: yAxes,
      dataZoom: [
        { type: "inside", xAxisIndex: xIdxList, start: 0, end: 100 },
        { type: "slider", xAxisIndex: xIdxList, bottom: 0, height: 16, textStyle: { color: "#8a97a8" } },
      ],
      series,
    };

    chart.setOption(option, true);

    chart.off("click");
    chart.on("click", (params: any) => {
      if (params.componentType === "series" && params.seriesName === "国家发展K线") {
        const c = candles[params.dataIndex];
        if (c) selectCandle(c.id);
      }
    });
  }, [
    candles,
    config.showEvents,
    config.showVolume,
    config.showTrend,
    config.showMA,
    config.showJointStateTrack,
    config.showJointStateBackground,
    config.showCapitalFormationTrack,
    config.countryCodes,
    config.candlePeriod,
    config.startYear,
    config.endYear,
    config.selectedMetric,
    config.weights,
    db,
    allEvents,
    selectCandle,
    jointDisplay,
    datasetMode,
  ]);

  const exportImage = () => {
    const chart = chartRef.current;
    if (!chart) return;
    const url = chart.getDataURL({ type: "png", pixelRatio: 2, backgroundColor: "#0e131a" });
    downloadFile(`ndc-${primary}-${config.candlePeriod}y.png`, url, "image/png");
  };

  return (
    <div className="chart-wrap">
      <div className="chart-toolbar">
        <span className="muted tiny">
          主图：{config.selectedMetric === "composite" ? "综合指数" : DIMENSION_MAP[config.selectedMetric]?.name}
        </span>
        {config.showJointStateTrack && <span className="faint tiny">｜ 联合动能状态轨道已开启</span>}
        {config.showCapitalFormationTrack &&
          (capitalAllowed ? (
            <span className="faint tiny">｜ 资本形成研究轨道已开启（真实 WDI 数据）</span>
          ) : (
            <span className="faint tiny">｜ 资本形成轨道（模拟模式已隐藏，需切换真实 Pilot 才显示）</span>
          ))}
        <span className="faint tiny">｜ 点击任意 K 线查看右侧详情</span>
        <button style={{ marginLeft: "auto" }} onClick={exportImage}>
          导出图片
        </button>
      </div>
      <div className="chart-canvas" ref={elRef} />
      <JointStateLegend />
      <CapitalFormationLegend />
    </div>
  );
}
