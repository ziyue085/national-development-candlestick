/**
 * Phase 17D.4 — 国家发展动能真实数据最小原型（Layer 2 零轴柱状视图）。
 *
 * 定位：三层研究架构中 L2 change（动能）的第一次真实数据原生表达。
 * 数据链路：realDataset.curated.gdpGrowth → 只读 adapter → Layer 2 typed series → 本视图。
 * 不经过 realScoring / DEFAULT_WEIGHTS / scoreDBByMode / composite /
 * candleService / CandlestickChart。研究实验层组件，非生产功能。
 *
 * 图型语义（预注册冻结）：零轴年度柱状图，正增长向上、负增长向下，
 * 零轴始终可见；缺失保持 gap；负值原样保留。
 */

import { useEffect, useMemo, useRef } from "react";
import * as echarts from "echarts";
import "./layer2MomentumView.css";
import {
  buildLayer2AriaSummary,
  buildLayer2MomentumSeries,
} from "./layer2MomentumAdapter";
import type { Layer2MomentumSeries } from "./layer2MomentumTypes";

const LABEL_ZH: Record<string, string> = {
  REAL_WORLD_BANK_PILOT: "真实数据 Pilot（World Bank）",
  L2_DEVELOPMENT_MOMENTUM: "Layer 2 发展动能（change）",
  NOT_OFFICIAL_INDEX: "非官方指数",
  NO_RANKING: "不含排名",
  NO_COMPOSITE: "不含综合评分",
};

function buildOption(series: Layer2MomentumSeries): echarts.EChartsOption {
  return {
    backgroundColor: "transparent",
    grid: { left: 70, right: 24, top: 32, bottom: 40 },
    tooltip: {
      trigger: "axis",
      valueFormatter: (v) =>
        v == null ? "缺失（不插值）" : `${Number(v).toFixed(2)} ${series.unit}`,
    },
    xAxis: {
      type: "category",
      name: "年份",
      data: series.points.map((p) => String(p.year)),
      axisLabel: { color: "#9aa4b2" },
    },
    yAxis: {
      type: "value",
      name: `${series.unit}（年度实际增长率）`,
      axisLabel: { color: "#9aa4b2" },
      splitLine: { lineStyle: { color: "rgba(154,164,178,0.15)" } },
      // 零轴语义：正负增长围绕 0 轴展开
      axisLine: { show: true, lineStyle: { color: "#9aa4b2" } },
    },
    series: [
      {
        name: `${series.countryNameZh} ${series.indicatorNameZh}`,
        type: "bar",
        // 缺失保持 gap：null 不画柱、不插值、不填 0
        data: series.points.map((p) => p.value),
        barMaxWidth: 22,
        itemStyle: {
          // 带符号语义可视化：正增长与负增长分色，负值不取绝对值
          color: (params) =>
            typeof params.value === "number" && params.value < 0 ? "#e06c75" : "#4fc08d",
        },
        markLine: {
          symbol: "none",
          silent: true,
          lineStyle: { color: "#c8cdd6", type: "solid", width: 1 },
          data: [{ yAxis: 0 }],
          label: { show: false },
        },
      },
    ],
  };
}

export function Layer2MomentumView() {
  const result = useMemo(() => buildLayer2MomentumSeries(), []);
  const chartRef = useRef<HTMLDivElement | null>(null);

  const series = result.status === "ok" ? result.series : null;
  const ariaSummary = series ? buildLayer2AriaSummary(series) : "";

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
      <section className="l2mm l2mm-blocked" aria-label="Layer 2 发展动能原型：已阻断">
        <h3>国家发展动能真实数据最小原型（Phase 17D.4）</h3>
        <p className="l2mm-blocked-title">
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
      className="l2mm"
      tabIndex={0}
      aria-label={`国家发展动能真实数据最小原型。${ariaSummary}`}
    >
      <header className="l2mm-head">
        <h3>国家发展动能真实数据最小原型（Phase 17D.4 研究原型）</h3>
        <div className="l2mm-labels">
          {series.labels.map((l) => (
            <span key={l} className={`l2mm-badge l2mm-badge-${l.toLowerCase()}`}>
              {LABEL_ZH[l] ?? l}
            </span>
          ))}
        </div>
      </header>

      <p className="l2mm-disclaimer">
        本视图是三层研究架构中 Layer 2（change / 发展动能）的第一次真实数据原生表达：
        直接消费 World Bank 官方年度实际 GDP 增长率（NY.GDP.MKTP.KD.ZG），
        <b>不自行差分、不经过 composite / 权重聚合 / K 线管线</b>，
        非官方国家发展指数，不构成国家排名或综合评分。
        零轴柱状：正增长向上、负增长向下（负值原样保留）；缺失年份保持空缺。
      </p>

      <dl className="l2mm-meta">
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
          <dd>{series.unit}（官方年度实际增长率，非自行差分）</dd>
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
          <dt>负增长年份</dt>
          <dd>
            {series.negativeYears.length === 0
              ? "全期无（若出现将以负柱原样呈现，不取绝对值）"
              : `${series.negativeYears.join("、")}（负值原样保留）`}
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
          <dd>Layer 2 国家发展动能（change 表达；零轴柱状为层原生视图，非 K 线）</dd>
        </div>
      </dl>

      <div ref={chartRef} className="l2mm-chart" role="img" aria-label={ariaSummary} />
      <p className="l2mm-sr-summary">{ariaSummary}</p>
    </section>
  );
}

export default Layer2MomentumView;
