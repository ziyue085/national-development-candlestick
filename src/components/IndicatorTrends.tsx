import { useEffect, useRef } from "react";
import * as echarts from "echarts";
import { useStore } from "../store";
import { DIMENSIONS, DIMENSION_MAP } from "../config";

export function IndicatorTrends() {
  const config = useStore((s) => s.config);
  const db = useStore((s) => s.db);
  const primary = config.countryCodes[0];
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current || !db) return;
    const chart = echarts.init(ref.current, "dark");
    const years: number[] = [];
    for (let y = config.startYear; y <= config.endYear; y++) years.push(y);
    const series = DIMENSIONS.map((d) => ({
      name: d.shortName,
      type: "line",
      showSymbol: false,
      data: years.map((y) => {
        const sc = db.byCountry[primary]?.[y - 1950];
        return sc ? sc.dims[d.id] ?? null : null;
      }),
      lineStyle: { color: d.color, width: 1.2 },
      itemStyle: { color: d.color },
    }));
    chart.setOption({
      backgroundColor: "transparent",
      tooltip: { trigger: "axis" },
      legend: { top: 0, textStyle: { color: "#8a97a8", fontSize: 11 } },
      grid: { left: 40, right: 16, top: 30, bottom: 28 },
      xAxis: { type: "category", data: years, axisLabel: { color: "#8a97a8", fontSize: 10 } },
      yAxis: { type: "value", max: 100, axisLabel: { color: "#8a97a8", fontSize: 10 }, splitLine: { lineStyle: { color: "#1b2433" } } },
      dataZoom: [{ type: "inside" }, { type: "slider", height: 14, bottom: 0 }],
      series,
    });
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      chart.dispose();
    };
  }, [db, primary, config.startYear, config.endYear]);

  return <div ref={ref} style={{ width: "100%", height: "100%" }} />;
}
