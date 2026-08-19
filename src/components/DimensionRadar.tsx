import { useEffect, useRef } from "react";
import * as echarts from "echarts";
import { DIMENSIONS } from "../config";

export function DimensionRadar({ dims }: { dims: Record<string, number | null> }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const chart = echarts.init(ref.current, "dark");
    const indicator = DIMENSIONS.map((d) => ({ name: d.shortName, max: 100 }));
    const data = DIMENSIONS.map((d) => dims[d.id] ?? 0);
    chart.setOption({
      backgroundColor: "transparent",
      radar: {
        indicator,
        radius: "62%",
        axisName: { color: "#8a97a8", fontSize: 10 },
        splitLine: { lineStyle: { color: "#1b2433" } },
        splitArea: { areaStyle: { color: ["#141b25", "#161e2a"] } },
        axisLine: { lineStyle: { color: "#2e3c50" } },
      },
      series: [
        {
          type: "radar",
          data: [{ value: data, areaStyle: { color: "rgba(78,161,255,0.25)" }, lineStyle: { color: "#4ea1ff" } }],
        },
      ],
    });
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      chart.dispose();
    };
  }, [dims]);

  return <div ref={ref} style={{ width: "100%", height: 240 }} />;
}
