/**
 * Theme system —— Frontend Product Polish V1。
 *
 * 三种模式：dark / light / system（默认跟随系统，之后记住用户显式选择）。
 * - 状态持久化到 localStorage（key: ndc-theme-mode）。
 * - 在 <html> 上写 data-theme="dark|light"，CSS 变量据此切换；
 *   所有产品层与 Research Lab 的 DOM 都通过 CSS 变量自动跟随主题。
 * - ECharts 画布：注册 pvDark / pvLight 两套主题，useThemedChart 负责
 *   初始化与主题切换时的重新上色，保证图表也跟随主题（不出现“页面白、图黑”）。
 *
 * 不改动任何研究 authority / 数据逻辑；主题只影响呈现。
 */

import { useEffect, useRef } from "react";
import { create } from "zustand";
import * as echarts from "echarts";

export type ThemeMode = "dark" | "light" | "system";
export type ResolvedTheme = "dark" | "light";

const STORAGE_KEY = "ndc-theme-mode";

function systemPref(): ResolvedTheme {
  if (typeof window === "undefined" || !window.matchMedia) return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function resolve(mode: ThemeMode): ResolvedTheme {
  if (mode === "system") return systemPref();
  return mode;
}

interface ThemeState {
  mode: ThemeMode;
  resolved: ResolvedTheme;
  setMode: (m: ThemeMode) => void;
  init: () => void;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  mode: "system",
  resolved: "dark",

  setMode: (m) => {
    const resolved = resolve(m);
    try {
      localStorage.setItem(STORAGE_KEY, m);
    } catch {
      /* ignore */
    }
    document.documentElement.setAttribute("data-theme", resolved);
    set({ mode: m, resolved });
  },

  init: () => {
    let mode: ThemeMode = "system";
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as ThemeMode | null;
      if (saved === "dark" || saved === "light" || saved === "system") mode = saved;
    } catch {
      /* ignore */
    }
    const resolved = resolve(mode);
    document.documentElement.setAttribute("data-theme", resolved);
    set({ mode, resolved });

    if (typeof window !== "undefined" && window.matchMedia) {
      const mq = window.matchMedia("(prefers-color-scheme: light)");
      const onChange = () => {
        if (get().mode === "system") {
          const r = systemPref();
          document.documentElement.setAttribute("data-theme", r);
          set({ resolved: r });
        }
      };
      // addEventListener 兼容旧浏览器
      if (mq.addEventListener) mq.addEventListener("change", onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  },
}));

export function useResolvedTheme(): ResolvedTheme {
  return useThemeStore((s) => s.resolved);
}

/* ---------------- ECharts 主题 ---------------- */

// 暗色：沿用既有产品调性（与 :root 暗色变量一致）。
const pvDark: echarts.EChartsCoreOption = {
  color: ["#4ea1ff", "#36c5b0", "#f6c343", "#b389ff", "#e35d6a", "#7fd1c4"],
  backgroundColor: "transparent",
  textStyle: { color: "#d8e0ea" },
  title: { textStyle: { color: "#d8e0ea" } },
  legend: { textStyle: { color: "#8a97a8" } },
  tooltip: {
    backgroundColor: "rgba(20,27,37,0.96)",
    borderColor: "#2e3c50",
    textStyle: { color: "#d8e0ea" },
  },
  categoryAxis: {
    axisLine: { lineStyle: { color: "#2e3c50" } },
    axisTick: { lineStyle: { color: "#2e3c50" } },
    axisLabel: { color: "#8a97a8" },
    splitLine: { lineStyle: { color: "#1b2433" } },
  },
  valueAxis: {
    axisLine: { lineStyle: { color: "#2e3c50" } },
    axisTick: { lineStyle: { color: "#2e3c50" } },
    axisLabel: { color: "#8a97a8" },
    splitLine: { lineStyle: { color: "#1b2433", type: "dashed" } },
  },
  timeAxis: {
    axisLine: { lineStyle: { color: "#2e3c50" } },
    axisLabel: { color: "#8a97a8" },
    splitLine: { lineStyle: { color: "#1b2433" } },
  },
};

// 日间：浅底、深蓝黑字、淡网格、白 tooltip + 轻阴影。
const pvLight: echarts.EChartsCoreOption = {
  color: ["#2f7fe0", "#0fa389", "#c98a00", "#7c4dff", "#d23b4c", "#1f9e8a"],
  backgroundColor: "transparent",
  textStyle: { color: "#1f2a3a" },
  title: { textStyle: { color: "#1f2a3a" } },
  legend: { textStyle: { color: "#5a6678" } },
  tooltip: {
    backgroundColor: "rgba(255,255,255,0.98)",
    borderColor: "#d4dce8",
    textStyle: { color: "#1f2a3a" },
    extraCssText: "box-shadow: 0 6px 24px rgba(31,42,58,0.14);",
  },
  categoryAxis: {
    axisLine: { lineStyle: { color: "#c3cedd" } },
    axisTick: { lineStyle: { color: "#c3cedd" } },
    axisLabel: { color: "#5a6678" },
    splitLine: { lineStyle: { color: "#e8edf4" } },
  },
  valueAxis: {
    axisLine: { lineStyle: { color: "#c3cedd" } },
    axisTick: { lineStyle: { color: "#c3cedd" } },
    axisLabel: { color: "#5a6678" },
    splitLine: { lineStyle: { color: "#e8edf4", type: "dashed" } },
  },
  timeAxis: {
    axisLine: { lineStyle: { color: "#c3cedd" } },
    axisLabel: { color: "#5a6678" },
    splitLine: { lineStyle: { color: "#e8edf4" } },
  },
};

let registered = false;
export function registerEchartsThemes(): void {
  if (registered) return;
  registered = true;
  echarts.registerTheme("pvDark", pvDark);
  echarts.registerTheme("pvLight", pvLight);
}

export function themeName(): "pvDark" | "pvLight" {
  return useThemeStore.getState().resolved === "light" ? "pvLight" : "pvDark";
}

/**
 * useThemedChart —— 拥有 ECharts 实例生命周期的 hook。
 *
 * - 初始化使用当前 resolved 主题（pvDark / pvLight）。
 * - resolved 变化或 deps 变化时，dispose 并重新 init + setOption（同实例无法换主题）。
 * - 组件只需提供一个 option 工厂，数据变化也通过 deps 触发重绘。
 */
export function useThemedChart(
  elRef: React.RefObject<HTMLElement>,
  getOption: () => echarts.EChartsOption,
  deps: unknown[] = []
): React.MutableRefObject<echarts.ECharts | null> {
  const resolved = useThemeStore((s) => s.resolved);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const getOpt = useRef(getOption);
  getOpt.current = getOption;

  useEffect(() => {
    if (!elRef.current) return;
    registerEchartsThemes();
    const chart = echarts.init(
      elRef.current,
      resolved === "light" ? "pvLight" : "pvDark",
      { renderer: "canvas" }
    );
    chartRef.current = chart;
    chart.setOption(getOpt.current());
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(elRef.current);
    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolved, ...deps]);

  return chartRef;
}
