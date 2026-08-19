/**
 * Phase 17D.3 — 国家发展水平真实数据最小原型（Layer 1 原生趋势视图）。
 *
 * 定位：Phase 17D.2 架构冻结后的第一次真实数据重新表达验证。
 * 数据链路：realDataset.curated → 只读 adapter → Layer 1 typed series → 本视图。
 * 不经过 realScoring / DEFAULT_WEIGHTS / scoreDBByMode / composite /
 * candleService / CandlestickChart。研究实验层组件，非生产功能。
 */

import { useEffect, useMemo, useRef } from "react";
import * as echarts from "echarts";
import "./layer1RealTrendView.css";
import {
  buildLayer1AriaSummary,
  buildLayer1RealTrendSeries,
} from "./layer1RealTrendAdapter";
import type { Layer1RealTrendSeries } from "./layer1RealTrendTypes";

const LABEL_ZH: Record<string, string> = {
  REAL_WORLD_BANK_PILOT: "真实数据 Pilot（World Bank）",
  L1_DEVELOPMENT_LEVEL: "Layer 1 发展水平（state）",
  NOT_OFFICIAL_INDEX: "非官方指数",
  NO_RANKING: "不含排名",
  NO_COMPOSITE: "不含综合评分",
};

function buildOption(series: Layer1RealTrendSeries): echarts.EChartsOption {
  return {
    backgroundColor: "transparent",
    grid: { left: 70, right: 24, top: 32, bottom: 40 },
    tooltip: {
      trigger: "axis",
      valueFormatter: (v) =>
        v == null ? "缺失（不插值）" : `${Number(v).toFixed(1)} ${series.unit}`,
    },
    xAxis: {
      type: "category",
      name: "年份",
      data: series.points.map((p) => String(p.year)),
      axisLabel: { color: "#9aa4b2" },
    },
    yAxis: {
      type: "value",
      name: series.unit,
      axisLabel: { color: "#9aa4b2" },
      splitLine: { lineStyle: { color: "rgba(154,164,178,0.15)" } },
    },
    series: [
      {
        name: `${series.countryNameZh} ${series.indicatorNameZh}`,
        type: "line",
        // 缺失保持 gap：null 不连线、不插值
        connectNulls: false,
        data: series.points.map((p) => p.value),
        symbol: "circle",
        symbolSize: 5,
        lineStyle: { width: 2, color: "#4fa3ff" },
        itemStyle: { color: "#4fa3ff" },
      },
    ],
  };
}

export function Layer1RealTrendView() {
  const result = useMemo(() => buildLayer1RealTrendSeries(), []);
  const chartRef = useRef<HTMLDivElement | null>(null);

  const series = result.status === "ok" ? result.series : null;
  const ariaSummary = series ? buildLayer1AriaSummary(series) : "";

  useEffect(() => {
    if (!series || !chartRef.current) return;
    const chart = echarts.init(chartRef.current, "dark", { renderer: "canvas" });
    chart.setOption(buildOption(series));
    const onResize = () => chart.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      chart.dispose();
    };
  }, [series]);

  if (result.status === "blocked") {
    return (
      <section className="l1rt l1rt-blocked" aria-label="Layer 1 真实数据原型：已阻断">
        <h3>国家发展水平真实数据最小原型（Phase 17D.3）</h3>
        <p className="l1rt-blocked-title">
          ⛔ 数据身份门禁未通过，视图已阻断（不会静默回退到 composite 或 mock）。
        </p>
        <ul>
          {result.reasons.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      </section>
    );
  }

  if (!series) return null;

  return (
    <section
      className="l1rt"
      tabIndex={0}
      aria-label={`国家发展水平真实数据最小原型。${ariaSummary}`}
    >
      <header className="l1rt-head">
        <h3>国家发展水平真实数据最小原型（Phase 17D.3 研究原型）</h3>
        <div className="l1rt-labels">
          {series.labels.map((l) => (
            <span key={l} className={`l1rt-badge l1rt-badge-${l.toLowerCase()}`}>
              {LABEL_ZH[l] ?? l}
            </span>
          ))}
        </div>
      </header>

      <p className="l1rt-disclaimer">
        本视图是 Phase 17D.2 架构冻结后的第一次真实数据重新表达验证：仅展示单国家、单指标的
        curated 原值长期趋势（Layer 1 / state），<b>非官方国家发展指数，不构成国家排名或综合评分</b>，
        不经过 composite / 权重聚合 / K 线管线。
      </p>

      <dl className="l1rt-meta">
        <div>
          <dt>国家</dt>
          <dd>
            {series.countryNameZh}（{series.countryCode}）
          </dd>
        </div>
        <div>
          <dt>指标</dt>
          <dd>
            {series.indicatorNameZh}（{series.indicatorNameEn}）
          </dd>
        </div>
        <div>
          <dt>单位</dt>
          <dd>{series.unit}</dd>
        </div>
        <div>
          <dt>来源</dt>
          <dd>
            {series.sourceName} · {series.seriesCode} · {series.license}
          </dd>
        </div>
        <div>
          <dt>vintage</dt>
          <dd>{series.vintage}</dd>
        </div>
        <div>
          <dt>时间范围</dt>
          <dd>
            {series.yearStart}–{series.yearEnd}
          </dd>
        </div>
        <div>
          <dt>有效观测</dt>
          <dd>{series.observedCount} 年</dd>
        </div>
        <div>
          <dt>缺失年份</dt>
          <dd>
            {series.missingYears.length === 0
              ? "无"
              : `${series.missingYears.join("、")}（保持空缺，不插值、不填 0）`}
          </dd>
        </div>
        <div>
          <dt>已知断点</dt>
          <dd>
            {series.breaks.length === 0
              ? "该指标该国当前无已登记断点（realDataset.breaks 只读转述）"
              : series.breaks.map((b) => `${b.year}：${b.description}`).join("；")}
          </dd>
        </div>
        <div>
          <dt>层级</dt>
          <dd>Layer 1 国家发展水平（state 表达；折线为层原生视图，非 K 线）</dd>
        </div>
      </dl>

      <div ref={chartRef} className="l1rt-chart" role="img" aria-label={ariaSummary} />
      <p className="l1rt-sr-summary">{ariaSummary}</p>
    </section>
  );
}

export default Layer1RealTrendView;
