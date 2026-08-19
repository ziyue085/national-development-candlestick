/**
 * TrajectoryChart —— 产品层主图（long-history line / area）。
 *
 * 设计原则（对应 spec §8 / §25）：
 * - 占空间、坐标清楚、单位清楚、来源清楚、tooltip 清楚；
 * - missing 年 value=null → connectNulls:false，主线真实断开，绝不平滑掩盖缺失；
 * - 默认不强行 OHLC / 股票牛熊；真实长期轨迹优先；
 * - 历史事件仅作轻量“时间上下文”标记（markLine），不写因果结论。
 *
 * 主题：跟随产品主题（dark / light），颜色从调色板取，图表画布同步切换。
 */

import { useEffect, useMemo, useRef } from "react";
import * as echarts from "echarts";
import type { ProductObservationStatus, ProductSeriesPoint, ProductValueFormat } from "../../data/product/types";
import { formatValue } from "../../data/product/realProductData";
import { registerEchartsThemes, useResolvedTheme } from "../../theme";

export interface ChartSeries {
  name: string;
  countryCode: string;
  color: string;
  points: ProductSeriesPoint[];
}

export interface ChartEvent {
  year: number;
  title: string;
  countryCode?: string;
}

const STATUS_LABEL: Record<ProductObservationStatus, string> = {
  observed: "Observed",
  officialEstimate: "Official estimate",
  officialUnspecified: "Official (unspecified)",
  modeledEstimate: "Modeled estimate",
  provisional: "Provisional",
  forecast: "Forecast",
  interpolated: "Interpolated",
  imputed: "Imputed",
  missing: "No observation",
};

interface ChartPalette {
  axisLine: string;
  axisLabel: string;
  splitLine: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  tooltipDim: string;
  tooltipValue: string;
  tooltipNote: string;
  markLine: string;
  markLabel: string;
}

const DARK: ChartPalette = {
  axisLine: "#2e3c50",
  axisLabel: "#8a97a8",
  splitLine: "#1b2433",
  tooltipBg: "rgba(20,27,37,0.96)",
  tooltipBorder: "#2e3c50",
  tooltipText: "#d8e0ea",
  tooltipDim: "#8a97a8",
  tooltipValue: "#d8e0ea",
  tooltipNote: "#5f6c7e",
  markLine: "#5f6c7e",
  markLabel: "#8a97a8",
};

const LIGHT: ChartPalette = {
  axisLine: "#c3cedd",
  axisLabel: "#5a6678",
  splitLine: "#e8edf4",
  tooltipBg: "rgba(255,255,255,0.98)",
  tooltipBorder: "#d4dce8",
  tooltipText: "#1f2a3a",
  tooltipDim: "#5a6678",
  tooltipValue: "#1f2a3a",
  tooltipNote: "#8b97a8",
  markLine: "#b3bdcc",
  markLabel: "#5a6678",
};

interface Props {
  series: ChartSeries[];
  unit: string;
  format: ProductValueFormat;
  events?: ChartEvent[];
  onSelectYear?: (year: number) => void;
}

export const COUNTRY_COLORS: Record<string, string> = {
  CHN: "#4ea1ff",
  USA: "#36c5b0",
  JPN: "#f6c343",
  IND: "#b389ff",
};

function buildOption(
  series: ChartSeries[],
  unit: string,
  format: ProductValueFormat,
  events: ChartEvent[],
  palette: ChartPalette,
  onSelectYear?: (year: number) => void
): echarts.EChartsOption {
  const years = series[0]?.points.map((p) => p.year) ?? [];
  const single = series.length === 1;

  const echSeries: echarts.SeriesOption[] = series.map((s) => {
    const base: echarts.LineSeriesOption = {
      name: s.name,
      type: "line",
      data: s.points.map((p) => (p.value === null ? null : p.value)),
      connectNulls: false,
      showSymbol: false,
      symbolSize: 6,
      lineStyle: { width: single ? 2.4 : 2, color: s.color },
      itemStyle: { color: s.color },
      emphasis: { focus: "series" },
      ...(single ? { areaStyle: { opacity: 0.12, color: s.color } } : {}),
    };
    // 上下文事件 markLine（仅首条 series 挂，避免重复）
    if (single && events.length) {
      base.markLine = {
        silent: false,
        symbol: "none",
        lineStyle: { color: palette.markLine, width: 1, type: "dashed", opacity: 0.6 },
        label: {
          color: palette.markLabel,
          fontSize: 10,
          formatter: (p: { name?: string }) => p.name ?? "",
          position: "insideEndTop",
        },
        data: events
          .filter((e) => years.includes(e.year))
          .map((e) => ({ xAxis: e.year, name: e.title })),
      };
    }
    return base;
  });

  return {
    backgroundColor: "transparent",
    grid: { left: 64, right: 24, top: 28, bottom: 48 },
    tooltip: {
      trigger: "axis",
      backgroundColor: palette.tooltipBg,
      borderColor: palette.tooltipBorder,
      textStyle: { color: palette.tooltipText, fontSize: 12 },
      formatter: (params: unknown) => {
        const arr = params as Array<{ axisValue: string; seriesName: string; value: number | null; color: string }>;
        if (!arr.length) return "";
        const year = arr[0].axisValue;
        const lines = arr.map((a) => {
          const v = a.value;
          const txt = v === null || v === undefined ? "—" : formatValue(v, format);
          return `<div style="display:flex;align-items:center;gap:6px;margin:2px 0">
            <span style="width:8px;height:8px;border-radius:50%;background:${a.color};display:inline-block"></span>
            <span style="color:${palette.tooltipDim}">${a.seriesName}</span>
            <b style="margin-left:auto;color:${palette.tooltipValue}">${txt}</b></div>`;
        });
        return `<div style="font-weight:600;margin-bottom:4px;color:${palette.tooltipText}">${year}</div>${lines.join("")}
          <div style="color:${palette.tooltipNote};font-size:10px;margin-top:4px">${unit} · 悬停查看，点击“查看数据证据”溯源</div>`;
      },
    },
    xAxis: {
      type: "category",
      data: years.map(String),
      boundaryGap: false,
      axisLine: { lineStyle: { color: palette.axisLine } },
      axisLabel: { color: palette.axisLabel, fontSize: 11, hideOverlap: true },
      splitLine: { show: false },
    },
    yAxis: {
      type: "value",
      name: unit,
      nameTextStyle: { color: palette.tooltipNote, fontSize: 11, align: "left" },
      scale: true,
      axisLabel: {
        color: palette.axisLabel,
        fontSize: 11,
        formatter: (v: number) => formatValue(v, format),
      },
      splitLine: { lineStyle: { color: palette.splitLine, type: "dashed" } },
    },
    series: echSeries,
  };
}

export function TrajectoryChart({ series, unit, format, events = [], onSelectYear }: Props) {
  const elRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const onSelectRef = useRef(onSelectYear);
  onSelectRef.current = onSelectYear;
  const resolved = useResolvedTheme();

  const option = useMemo(
    () => buildOption(series, unit, format, events, resolved === "light" ? LIGHT : DARK, onSelectYear),
    [series, unit, format, events, resolved]
  );

  useEffect(() => {
    if (!elRef.current) return;
    registerEchartsThemes();
    const chart = echarts.init(
      elRef.current,
      resolved === "light" ? "pvLight" : "pvDark",
      { renderer: "canvas" }
    );
    chartRef.current = chart;
    chart.on("click", (params: { componentType?: string; dataIndex?: number }) => {
      if (params.componentType === "series" && params.dataIndex !== undefined && onSelectRef.current) {
        const yr = series[0]?.points[params.dataIndex]?.year;
        if (yr !== undefined) onSelectRef.current(yr);
      }
    });
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(elRef.current);
    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolved]);

  useEffect(() => {
    chartRef.current?.setOption(option, true);
  }, [option]);

  const hasData = series.some((s) => s.points.some((p) => p.value !== null));

  return (
    <div className="pv-chart-wrap">
      <div ref={elRef} className="pv-chart" role="img" aria-label={`${unit} 长期轨迹图`} />
      {!hasData && <div className="pv-chart-empty">该指标在此范围内无可用观测</div>}
    </div>
  );
}

export { STATUS_LABEL };
