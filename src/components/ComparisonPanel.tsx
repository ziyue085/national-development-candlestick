import { useEffect, useRef } from "react";
import * as echarts from "echarts";
import { useStore } from "../store";
import { COUNTRIES } from "../data/countries";
import { DIMENSIONS, DIMENSION_MAP } from "../config";
import { getComparisonSeries, getDimensionComparison } from "../services/comparisonService";
import { getCompositeScoreLabel } from "../utils/labels";

export function ComparisonPanel() {
  const config = useStore((s) => s.config);
  const db = useStore((s) => s.db);
  const datasetMode = useStore((s) => s.datasetMode);
  const lineRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  const a = config.countryCodes[0];
  const b = config.countryCodes[1];

  useEffect(() => {
    if (!lineRef.current || !db || !a || !b) return;
    const chart = echarts.init(lineRef.current, "dark");
    const cmp = getComparisonSeries(db, a, b, config.startYear, config.endYear, config.selectedMetric);
    const nameA = COUNTRIES.find((c) => c.code === a)?.name ?? a;
    const nameB = COUNTRIES.find((c) => c.code === b)?.name ?? b;
    chart.setOption({
      backgroundColor: "transparent",
      tooltip: { trigger: "axis" },
      legend: { top: 0, textStyle: { color: "#8a97a8", fontSize: 11 } },
      grid: { left: 40, right: 16, top: 30, bottom: 28 },
      xAxis: { type: "category", data: cmp.years, axisLabel: { color: "#8a97a8", fontSize: 10 } },
      yAxis: { type: "value", max: 100, axisLabel: { color: "#8a97a8", fontSize: 10 }, splitLine: { lineStyle: { color: "#1b2433" } } },
      series: [
        { name: nameA, type: "line", showSymbol: false, data: cmp.a, lineStyle: { color: "#4ea1ff" } },
        { name: nameB, type: "line", showSymbol: false, data: cmp.b, lineStyle: { color: "#f6c343" } },
      ],
    });
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(lineRef.current);
    return () => {
      ro.disconnect();
      chart.dispose();
    };
  }, [db, a, b, config.startYear, config.endYear, config.selectedMetric]);

  useEffect(() => {
    if (!barRef.current || !db || !a || !b) return;
    const chart = echarts.init(barRef.current, "dark");
    const dimCmp = getDimensionComparison(db, a, b, config.endYear);
    const cats = DIMENSIONS.map((d) => d.shortName);
    const dataA = DIMENSIONS.map((d) => dimCmp[d.id]?.a ?? null);
    const dataB = DIMENSIONS.map((d) => dimCmp[d.id]?.b ?? null);
    const nameA = COUNTRIES.find((c) => c.code === a)?.name ?? a;
    const nameB = COUNTRIES.find((c) => c.code === b)?.name ?? b;
    chart.setOption({
      backgroundColor: "transparent",
      tooltip: { trigger: "axis" },
      legend: { top: 0, textStyle: { color: "#8a97a8", fontSize: 11 } },
      grid: { left: 40, right: 16, top: 30, bottom: 40 },
      xAxis: { type: "category", data: cats, axisLabel: { color: "#8a97a8", fontSize: 10, interval: 0, rotate: 30 } },
      yAxis: { type: "value", max: 100, axisLabel: { color: "#8a97a8", fontSize: 10 }, splitLine: { lineStyle: { color: "#1b2433" } } },
      series: [
        { name: nameA, type: "bar", data: dataA, itemStyle: { color: "#4ea1ff" } },
        { name: nameB, type: "bar", data: dataB, itemStyle: { color: "#f6c343" } },
      ],
    });
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(barRef.current);
    return () => {
      ro.disconnect();
      chart.dispose();
    };
  }, [db, a, b, config.endYear]);

  if (!a || !b) {
    return <div className="empty">请在左侧或顶栏再添加一个国家，进行双国家对比（最多 4 个）。</div>;
  }
  const nameA = COUNTRIES.find((c) => c.code === a)?.name ?? a;
  const nameB = COUNTRIES.find((c) => c.code === b)?.name ?? b;

  return (
    <div>
      <p className="tiny faint" style={{ marginTop: 0 }}>
        对比口径：{config.comparisonMode === "historicalSelf" ? "相对本国历史" : "同年横向比较"} ｜
        指标：{config.selectedMetric === "composite" ? "综合指数" : DIMENSION_MAP[config.selectedMetric]?.name} ｜
        期末年份：{config.endYear}
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div>
          <div className="tiny muted">综合/指标走势对比（{nameA} vs {nameB}）</div>
          <div ref={lineRef} style={{ width: "100%", height: 200 }} />
        </div>
        <div>
          <div className="tiny muted">期末维度分对比（{config.endYear}）</div>
          <div ref={barRef} style={{ width: "100%", height: 200 }} />
        </div>
      </div>
      <p className="tiny faint">
        注意：不同国家的发展路径、制度与文化不可机械比较；横向百分位仅反映相对位置，不代表绝对优劣。
      </p>
    </div>
  );
}
