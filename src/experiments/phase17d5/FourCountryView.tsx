/**
 * Phase 17D.5 — 四国分层真实数据视图（国家选择器 + Layer 1 + Layer 2）。
 *
 * 交互模型（预注册冻结）：单国选择式查看，默认 CHN；切换国家后
 * Layer 1 / Layer 2 及全部数据身份同步更新；不重新请求网络；
 * 不重算 composite；不修改旧 realPilot store；不替换首页。
 *
 * 明确禁止：按值排序、名次类标签、红绿价值判断、汇总评分、
 * 排名、K 线、跨国因果解释。
 */

import { useEffect, useMemo, useRef, useState } from "react";
import * as echarts from "echarts";
import "./fourCountryView.css";
import {
  buildFourCountryAriaSummary,
  buildLayerNativeSeries,
} from "./fourCountryAdapter";
import type {
  LayerNativeResult,
  LayerNativeSeries,
  SupportedCountry,
  SupportedMetric,
} from "./fourCountryTypes";
import { COUNTRY_NAMES_ZH, SUPPORTED_COUNTRIES } from "./fourCountryTypes";

/** Layer 1 可选指标（Stage K 门禁通过后加入 lifeExpectancy） */
const L1_METRICS: readonly { key: SupportedMetric; labelZh: string }[] = [
  { key: "gdpPerCapita", labelZh: "人均实际GDP" },
  { key: "lifeExpectancy", labelZh: "预期寿命" },
];

const LABEL_ZH: Record<string, string> = {
  REAL_WORLD_BANK_PILOT: "真实数据 Pilot（World Bank）",
  LAYER_NATIVE_VIEW: "分层原生视图",
  NOT_OFFICIAL_INDEX: "非官方指数",
  NO_RANKING: "不含排名",
  NO_COMPOSITE: "不含综合评分",
  NO_CAUSAL_CLAIM: "不含因果结论",
  L1_DEVELOPMENT_LEVEL: "Layer 1 发展水平（state）",
  STATE_NOT_MOMENTUM: "状态非动能",
  L2_DEVELOPMENT_MOMENTUM: "Layer 2 发展动能（change）",
  ANNUAL_RATE_NOT_LEVEL: "年率非水平",
  NOT_FINANCIAL_CANDLE: "非金融K线",
};

function buildLevelOption(series: LayerNativeSeries): echarts.EChartsOption {
  return {
    backgroundColor: "transparent",
    grid: { left: 78, right: 24, top: 32, bottom: 40 },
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
      name: series.unit,
      scale: true,
      axisLabel: { color: "#9aa4b2" },
      splitLine: { lineStyle: { color: "rgba(154,164,178,0.15)" } },
    },
    series: [
      {
        name: `${series.countryName} ${series.metricName}`,
        type: "line",
        data: series.points.map((p) => p.value),
        connectNulls: false,
        showSymbol: true,
        symbolSize: 5,
        lineStyle: { width: 2, color: "#4c9aff" },
        itemStyle: { color: "#4c9aff" },
      },
    ],
  };
}

function buildMomentumOption(series: LayerNativeSeries): echarts.EChartsOption {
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
      axisLine: { show: true, lineStyle: { color: "#9aa4b2" } },
    },
    series: [
      {
        name: `${series.countryName} ${series.metricName}`,
        type: "bar",
        data: series.points.map((p) => p.value),
        barMaxWidth: 22,
        // 中性单色：不用红绿做"好/坏"价值判断；负值自然落在零轴下方
        itemStyle: { color: "#7c8fff" },
        markLine: {
          silent: true,
          symbol: "none",
          lineStyle: { color: "#9aa4b2", type: "solid", width: 1 },
          data: [{ yAxis: 0 }],
          label: { show: false },
        },
      },
    ],
  };
}

function useEchart(option: echarts.EChartsOption | null) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!ref.current || !option) return;
    const chart = echarts.init(ref.current);
    chart.setOption(option);
    const onResize = () => chart.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      chart.dispose();
    };
  }, [option]);
  return ref;
}

function IdentityPanel({ series }: { series: LayerNativeSeries }) {
  return (
    <dl className="fc-identity">
      <div><dt>指标代码</dt><dd>{series.seriesCode}</dd></div>
      <div><dt>单位</dt><dd>{series.unit}</dd></div>
      <div><dt>来源</dt><dd>{series.sourceName}</dd></div>
      <div><dt>数据版本</dt><dd>{series.vintage}</dd></div>
      <div><dt>许可证</dt><dd>{series.license}</dd></div>
      <div><dt>覆盖</dt><dd>{series.startYear}–{series.endYear}（{series.observedCount} 观测）</dd></div>
      <div>
        <dt>缺失</dt>
        <dd>{series.missingYears.length === 0 ? "无（不插值）" : series.missingYears.join("、")}</dd>
      </div>
      <div>
        <dt>断点</dt>
        <dd>{series.breaks.length === 0 ? "无已知断点" : `${series.breaks.length} 处（如实转述）`}</dd>
      </div>
    </dl>
  );
}

function SeriesBlock({
  result,
  title,
  chartKind,
}: {
  result: LayerNativeResult;
  title: string;
  chartKind: "level" | "momentum";
}) {
  const option = useMemo(
    () =>
      result.status === "ok"
        ? chartKind === "momentum"
          ? buildMomentumOption(result.series)
          : buildLevelOption(result.series)
        : null,
    [result, chartKind],
  );
  const chartRef = useEchart(option);

  if (result.status === "blocked") {
    return (
      <section className="fc-block fc-blocked" role="status">
        <h4>{title}</h4>
        <p>
          该组合（{result.country} × {result.metricKey}）数据身份门禁未通过，已进入 blocked
          状态（不回退 mock、不回退 composite）。
        </p>
        <ul>
          {result.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </section>
    );
  }

  const s = result.series;
  return (
    <section className="fc-block">
      <h4>{title}</h4>
      <div className="fc-labels">
        {s.mandatoryLabels.map((l) => (
          <span className="fc-label" key={l}>
            {LABEL_ZH[l] ?? l}
          </span>
        ))}
      </div>
      <div
        className="fc-chart"
        ref={chartRef}
        role="img"
        aria-label={buildFourCountryAriaSummary(s)}
      />
      <p className="fc-sr-summary">{buildFourCountryAriaSummary(s)}</p>
      <IdentityPanel series={s} />
      {s.negativeYears.length > 0 && (
        <p className="fc-note">
          负值年份（真实衰退记录，保号渲染于零轴下方）：{s.negativeYears.join("、")}
        </p>
      )}
      {s.warnings.map((w) => (
        <p className="fc-note" key={w}>{w}</p>
      ))}
    </section>
  );
}

export function FourCountryView() {
  const [country, setCountry] = useState<SupportedCountry>("CHN");
  const [l1Metric, setL1Metric] = useState<SupportedMetric>("gdpPerCapita");

  const layer1 = useMemo(() => buildLayerNativeSeries(country, l1Metric), [country, l1Metric]);
  const layer2 = useMemo(() => buildLayerNativeSeries(country, "gdpGrowth"), [country]);

  return (
    <section className="fc-root" aria-label="Phase 17D.5 四国分层真实数据研究原型">
      <header className="fc-header">
        <h3>Phase 17D.5 · 四国分层真实数据原型（研究实验）</h3>
        <p className="fc-disclaimer">
          单国选择式查看。同一分层架构下逐国呈现 curated 原值，<strong>不构成国家排名</strong>、
          不含综合评分、不含优劣结论、非官方指数。
        </p>
      </header>

      <div className="fc-country-selector" role="radiogroup" aria-label="选择查看的国家">
        {SUPPORTED_COUNTRIES.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={country === c}
            className={country === c ? "fc-country fc-country-active" : "fc-country"}
            onClick={() => setCountry(c)}
          >
            {COUNTRY_NAMES_ZH[c]}（{c}）
          </button>
        ))}
      </div>
      <p className="fc-current" aria-live="polite">
        当前查看：{COUNTRY_NAMES_ZH[country]}（{country}）——单国视图，切换国家仅改变查看对象，
        无排序含义。
      </p>

      <div className="fc-metric-selector" role="radiogroup" aria-label="选择 Layer 1 指标">
        <span className="fc-metric-caption">Layer 1 指标：</span>
        {L1_METRICS.map((m) => (
          <button
            key={m.key}
            type="button"
            role="radio"
            aria-checked={l1Metric === m.key}
            className={l1Metric === m.key ? "fc-metric fc-metric-active" : "fc-metric"}
            onClick={() => setL1Metric(m.key)}
          >
            {m.labelZh}
          </button>
        ))}
      </div>

      <SeriesBlock
        result={layer1}
        title={`Layer 1 · 发展水平（state） — ${COUNTRY_NAMES_ZH[country]}`}
        chartKind="level"
      />
      <SeriesBlock
        result={layer2}
        title={`Layer 2 · 发展动能（change） — ${COUNTRY_NAMES_ZH[country]}`}
        chartKind="momentum"
      />

      <footer className="fc-footer">
        <p>
          数据链路：realDataset.curated → 只读 adapter → layer-native series → 本视图。
          不经过 scoreDBByMode / realScoring / DEFAULT_WEIGHTS / composite / candleService /
          CandlestickChart / Bridge1。Layer 3（发展兑现）仍为 Research Lab，不在本视图。
        </p>
      </footer>
    </section>
  );
}
