/**
 * Phase 17D.6 — 国家发展分层数据（Pilot）统一主线视图。
 *
 * 交互模型（预注册冻结）：
 *  - 国家选择器（radiogroup，默认 CHN）→ Layer 选择器（默认 L1）→ 指标选择器（仅当前层）；
 *  - 切层重置为该层默认指标（不静默保留无效 metric）；
 *  - 一次只显示一个国家、一个指标；不混轴、不叠加、不综合、不排名；
 *  - blocked 状态如实显示（BLOCKED_IDENTITY / BLOCKED_COVERAGE / BLOCKED_UNSUPPORTED_*）。
 *
 * 明确禁止：按值排序、名次类标签、红绿价值判断、汇总评分、
 * 排名、K 线、跨国因果解释、反向指标自动反转。
 */

import { useEffect, useMemo, useRef, useState } from "react";
import * as echarts from "echarts";
import "./mainlinePilotView.css";
import { buildMainlineAriaSummary, buildMainlineSeries } from "./mainlineAdapter";
import type {
  MainlineCountry,
  MainlineLayer,
  MainlineMetric,
  MainlineResult,
  MainlineSeries,
} from "./mainlineTypes";
import {
  DIRECTIONALITY_NOTES_ZH,
  LAYER_DEFAULT_METRIC,
  LAYER_METRICS,
  LAYER_NAMES_ZH,
  MAINLINE_COUNTRIES,
  MAINLINE_COUNTRY_NAMES_ZH,
  MAINLINE_LAYERS,
} from "./mainlineTypes";

const METRIC_LABELS_ZH: Record<MainlineMetric, string> = {
  gdpPerCapita: "人均实际GDP",
  lifeExpectancy: "预期寿命",
  infantMortality: "婴儿死亡率",
  fertilityRate: "总和生育率",
  industryShare: "工业增加值占GDP",
  gdpGrowth: "实际GDP增长率",
};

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

const BLOCKED_STATUS_ZH: Record<string, string> = {
  BLOCKED_IDENTITY: "数据身份门禁未通过（BLOCKED_IDENTITY）",
  BLOCKED_COVERAGE: "数据覆盖门禁未通过（BLOCKED_COVERAGE）",
  BLOCKED_UNSUPPORTED_LAYER: "该指标不属于当前 Layer（BLOCKED_UNSUPPORTED_LAYER）",
  BLOCKED_UNSUPPORTED_COUNTRY_METRIC: "组合超出冻结域（BLOCKED_UNSUPPORTED_COUNTRY_METRIC）",
};

function buildLevelOption(series: MainlineSeries): echarts.EChartsOption {
  return {
    backgroundColor: "transparent",
    grid: { left: 82, right: 24, top: 32, bottom: 40 },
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
        // 中性单色：颜色不表达国家或数值的价值优劣
        lineStyle: { width: 2, color: "#4c9aff" },
        itemStyle: { color: "#4c9aff" },
      },
    ],
  };
}

function buildMomentumOption(series: MainlineSeries): echarts.EChartsOption {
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
      name: `${series.unit}（官方年度增长率）`,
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
        // 中性单色：正负仅通过零轴上下位置区分，不用红绿做"好/坏"价值判断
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

function IdentityPanel({ series }: { series: MainlineSeries }) {
  return (
    <dl className="mp-identity" aria-label="数据身份面板">
      <div><dt>国家</dt><dd>{series.countryName}（{series.countryCode}）</dd></div>
      <div><dt>Layer</dt><dd>{LAYER_NAMES_ZH[series.layer]}</dd></div>
      <div><dt>指标</dt><dd>{series.metricName}（{series.metricNameEn}）</dd></div>
      <div><dt>指标代码</dt><dd>{series.seriesCode}</dd></div>
      <div><dt>单位</dt><dd>{series.unit}</dd></div>
      <div><dt>来源</dt><dd>{series.sourceName}</dd></div>
      <div><dt>数据版本</dt><dd>{series.vintage}</dd></div>
      <div><dt>许可证</dt><dd>{series.license}</dd></div>
      <div><dt>覆盖</dt><dd>{series.startYear}–{series.endYear}（{series.observedCount} 个有效观测）</dd></div>
      <div>
        <dt>缺失年份</dt>
        <dd>{series.missingYears.length === 0 ? "无（不插值）" : series.missingYears.join("、")}</dd>
      </div>
      <div>
        <dt>重复年份</dt>
        <dd>{series.duplicateYears.length === 0 ? "无" : series.duplicateYears.join("、")}</dd>
      </div>
      <div>
        <dt>已登记断点</dt>
        <dd>
          {series.breaks.length === 0
            ? "无已登记断点"
            : `${series.breaks.length} 处：${series.breaks.map((b) => `${b.year}(${b.type})`).join("、")}`}
        </dd>
      </div>
      <div><dt>状态</dt><dd>READY</dd></div>
    </dl>
  );
}

function MethodBoundary({ series }: { series: MainlineSeries }) {
  return (
    <details className="mp-method">
      <summary>方法边界与完整标签说明</summary>
      <p className="mp-direction-note">{DIRECTIONALITY_NOTES_ZH[series.directionality]}</p>
      <ul className="mp-method-list">
        <li>仅消费 realDataset.curated 原值：不下载、不重新生成、不改写数据。</li>
        <li>缺失保 gap（不插值）、负值与 0 原样保留、已登记断点如实转述（不平滑）。</li>
        <li>一次只显示一个国家的一个指标：不同单位不混轴、不叠加、不求和、不平均。</li>
        <li>不构成国家排名、综合评分、官方指数或国家优劣判断；不含跨国因果解释。</li>
        <li>Layer 2 直接消费官方年度增长率：不自行差分、不计算加速度、不制造金融 OHLC。</li>
        <li>Layer 3（发展兑现）仍为 Research Lab 研究资产，不在本入口。</li>
      </ul>
      <div className="mp-labels-full">
        {series.mandatoryLabels.map((l) => (
          <code key={l}>{l}</code>
        ))}
      </div>
    </details>
  );
}

function BlockedBlock({
  result,
}: {
  result: Exclude<MainlineResult, { status: "READY"; series: MainlineSeries }>;
}) {
  return (
    <section className="mp-block mp-blocked" role="status">
      <h4>{BLOCKED_STATUS_ZH[result.status] ?? result.status}</h4>
      <p>
        组合（{result.country} × {result.layer} × {result.metricKey}）未通过门禁，已进入 blocked
        状态：不回退 mock、不回退其他国家、不回退 composite。
      </p>
      <ul>
        {result.reasons.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
    </section>
  );
}

/** Phase 17D.7 — 时间范围过滤选项（添加到主线 Pilot） */
import type { TimeRange } from "../phase17d7/comparisonTypes";
import { DECADE_PRESETS } from "../phase17d7/comparisonTypes";

/** Phase 17D.8 — 可复现 view state + 确定性导出 */
import {
  DEFAULT_VIEW_STATE,
  decodeViewState,
  encodeViewState,
} from "../phase17d8/viewState";
import type { MainlineViewState, ViewStateError } from "../phase17d8/viewState";
import {
  exportSingleCountry,
  serializeCsv,
  serializeJson,
} from "../phase17d8/deterministicExport";
import {
  INDICATOR_ROLE_NAMES_ZH,
  buildMandatoryWarnings,
  getIndicatorContract,
} from "../phase17d8/indicatorSemanticContract";

/** 17D.8 — 语义契约面板：数值到底代表什么、0/负值/缺失怎么读 */
function SemanticContractPanel({ metricKey }: { metricKey: MainlineMetric }) {
  const contract = getIndicatorContract(metricKey);
  const warnings = buildMandatoryWarnings(metricKey);
  return (
    <section className="mp-semantics" aria-label="指标语义契约">
      <h4 className="mp-semantics-title">
        指标语义：{INDICATOR_ROLE_NAMES_ZH[contract.indicatorRole]}
      </h4>
      <dl className="mp-identity">
        <div><dt>数值含义</dt><dd>{contract.valueMeaning}</dd></div>
        <div><dt>0 的含义</dt><dd>{contract.zeroMeaning}</dd></div>
        <div><dt>负值含义</dt><dd>{contract.negativeMeaning}</dd></div>
        <div><dt>缺失含义</dt><dd>{contract.missingMeaning}</dd></div>
        <div><dt>比较资格</dt><dd>{contract.comparisonEligible}</dd></div>
        <div><dt>图表类型</dt><dd>{contract.chartType}</dd></div>
      </dl>
      <ul className="mp-warnings">
        {warnings.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
    </section>
  );
}

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * 从 URL query 恢复视图状态（17D.8）。
 * 非法参数一律 BLOCKED：不静默套用默认值，避免"链接被改过但图看起来正常"。
 */
function readInitialViewState(): { state: MainlineViewState; blocked: ViewStateError[] | null } {
  const raw = typeof window === "undefined" ? "" : window.location.search;
  const parsed = decodeViewState(raw);
  if (parsed.status === "BLOCKED") {
    return { state: { ...DEFAULT_VIEW_STATE }, blocked: parsed.errors };
  }
  return { state: parsed.state, blocked: null };
}

export function MainlinePilotView() {
  const [initialView] = useState(readInitialViewState);
  const [urlBlocked, setUrlBlocked] = useState<ViewStateError[] | null>(initialView.blocked);
  const [country, setCountry] = useState<MainlineCountry>(initialView.state.country);
  const [layer, setLayer] = useState<MainlineLayer>(initialView.state.layer);
  const [metric, setMetric] = useState<MainlineMetric>(initialView.state.metric);
  const [timeRange, setTimeRange] = useState<TimeRange>({
    startYear: initialView.state.startYear,
    endYear: initialView.state.endYear,
  });

  const viewState: MainlineViewState = useMemo(
    () => ({
      view: "PILOT",
      country,
      layer,
      metric,
      startYear: timeRange.startYear,
      endYear: timeRange.endYear,
    }),
    [country, layer, metric, timeRange.startYear, timeRange.endYear],
  );
  const shareQuery = useMemo(() => encodeViewState(viewState), [viewState]);

  // 把当前视图写回 URL：任何一张图都能被这段 query 精确复现
  useEffect(() => {
    if (urlBlocked) return; // 拦截态保留原始 query 作为可诊断证据，不覆盖
    if (typeof window === "undefined" || !window.history?.replaceState) return;
    window.history.replaceState(null, "", `${window.location.pathname}?${shareQuery}${window.location.hash}`);
  }, [urlBlocked, shareQuery]);

  const applyDefaultView = () => {
    setCountry(DEFAULT_VIEW_STATE.country);
    setLayer(DEFAULT_VIEW_STATE.layer);
    setMetric(DEFAULT_VIEW_STATE.metric);
    setTimeRange({ startYear: DEFAULT_VIEW_STATE.startYear, endYear: DEFAULT_VIEW_STATE.endYear });
    setUrlBlocked(null);
  };

  // 切层重置为该层默认指标（不静默保留无效 metric）
  const onLayerChange = (next: MainlineLayer) => {
    setLayer(next);
    setMetric(LAYER_DEFAULT_METRIC[next]);
  };

  const result = useMemo(() => buildMainlineSeries(country, layer, metric), [country, layer, metric]);

  // 时间范围过滤（不改值，只过滤展示；默认全范围，不影响现有测试）
  const filteredSeries = useMemo(() => {
    if (result.status !== "READY") return result;
    const s = result.series;
    const filteredPoints = s.points.filter(
      (p) => p.year >= timeRange.startYear && p.year <= timeRange.endYear,
    );
    const obs = filteredPoints.filter((p) => p.value !== null);
    const miss = filteredPoints.filter((p) => p.value === null).map((p) => p.year);
    return {
      status: "READY" as const,
      series: {
        ...s,
        points: filteredPoints,
        startYear: timeRange.startYear,
        endYear: timeRange.endYear,
        observedCount: obs.length,
        missingYears: miss,
        warnings: miss.length > 0
          ? [...s.warnings, `时间范围过滤后缺失年份（保持 gap）：${miss.join("、")}`]
          : s.warnings,
      },
    };
  }, [result, timeRange]);

  const option = useMemo(
    () =>
      filteredSeries.status === "READY"
        ? filteredSeries.series.layer === "L2_DEVELOPMENT_MOMENTUM"
          ? buildMomentumOption(filteredSeries.series)
          : buildLevelOption(filteredSeries.series)
        : null,
    [filteredSeries],
  );
  const chartRef = useEchart(option);

  // 确定性导出信封：contentDigest 只由视图状态与数据内容决定，与导出时刻无关
  const exportEnvelope = useMemo(
    () =>
      filteredSeries.status === "READY"
        ? exportSingleCountry(
            filteredSeries.series,
            { startYear: timeRange.startYear, endYear: timeRange.endYear },
            "DETERMINISTIC",
          )
        : null,
    [filteredSeries, timeRange.startYear, timeRange.endYear],
  );

  if (urlBlocked) {
    return (
      <section className="mp-root" aria-label="国家发展分层数据（Pilot）">
        <header className="mp-header">
          <h3>国家发展分层数据（Pilot）</h3>
        </header>
        <section className="mp-block mp-blocked" role="alert">
          <h4>视图链接参数未通过校验（BLOCKED_VIEW_STATE）</h4>
          <p>
            URL 中的视图参数不合法。此处<strong>不静默套用默认值</strong>、不裁剪到边界、不猜测意图——
            否则链接被改动后图仍"看起来正常"，读者会误以为看到的是原始视图。
          </p>
          <ul>
            {urlBlocked.map((e) => (
              <li key={`${e.code}:${e.detail}`}>
                <code>{e.code}</code> — {e.detail}
              </li>
            ))}
          </ul>
          <button className="mp-btn" type="button" onClick={applyDefaultView}>
            以默认视图打开（中国 · 人均实际GDP · {DEFAULT_VIEW_STATE.startYear}–{DEFAULT_VIEW_STATE.endYear}）
          </button>
        </section>
      </section>
    );
  }

  return (
    <section className="mp-root" aria-label="国家发展分层数据（Pilot）">
      <header className="mp-header">
        <h3>国家发展分层数据（Pilot）</h3>
        <p className="mp-disclaimer">
          四国分层真实数据主线入口（curated 原值）。单国、单层、单指标查看，
          <strong>不构成国家排名</strong>、不含综合评分、不含优劣结论、非官方指数、
          不构成完整国家发展评价。
        </p>
      </header>

      <div className="mp-selector" role="radiogroup" aria-label="选择查看的国家">
        <span className="mp-caption">国家：</span>
        {MAINLINE_COUNTRIES.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={country === c}
            className={country === c ? "mp-opt mp-opt-active" : "mp-opt"}
            onClick={() => setCountry(c)}
          >
            {MAINLINE_COUNTRY_NAMES_ZH[c]}（{c}）
          </button>
        ))}
      </div>

      <div className="mp-selector" role="radiogroup" aria-label="选择 Layer 分层">
        <span className="mp-caption">分层：</span>
        {MAINLINE_LAYERS.map((l) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={layer === l}
            className={layer === l ? "mp-opt mp-opt-active" : "mp-opt"}
            onClick={() => onLayerChange(l)}
          >
            {LAYER_NAMES_ZH[l]}
          </button>
        ))}
      </div>

      <div className="mp-selector" role="radiogroup" aria-label="选择当前分层的指标">
        <span className="mp-caption">指标：</span>
        {LAYER_METRICS[layer].map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={metric === m}
            className={metric === m ? "mp-opt mp-opt-active" : "mp-opt"}
            onClick={() => setMetric(m)}
          >
            {METRIC_LABELS_ZH[m]}
          </button>
        ))}
      </div>

      {/* 时间范围控制（17D.7） */}
      <div className="mp-time">
        <span className="mp-caption">时间范围：</span>
        <select
          aria-label="起始年份"
          value={timeRange.startYear}
          onChange={(e) => setTimeRange((t) => ({ ...t, startYear: Number(e.target.value) }))}
        >
          {Array.from({ length: 24 }, (_, i) => 2000 + i).map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <span> – </span>
        <select
          aria-label="结束年份"
          value={timeRange.endYear}
          onChange={(e) => setTimeRange((t) => ({ ...t, endYear: Number(e.target.value) }))}
        >
          {Array.from({ length: 24 }, (_, i) => 2000 + i).map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        {DECADE_PRESETS.filter((p) => p.label !== "全部可用").slice(0, 3).map((p) => (
          <button
            key={p.label}
            type="button"
            className="mp-btn-sm"
            onClick={() => setTimeRange({ startYear: p.start, endYear: p.end })}
          >
            {p.label}
          </button>
        ))}
        <button
          type="button"
          className="mp-btn-sm"
          onClick={() => setTimeRange({ startYear: 2000, endYear: 2023 })}
        >
          重置
        </button>
      </div>

      <p className="mp-current" aria-live="polite">
        当前查看：{MAINLINE_COUNTRY_NAMES_ZH[country]}（{country}）· {LAYER_NAMES_ZH[layer]} ·{" "}
        {METRIC_LABELS_ZH[metric]} · {timeRange.startYear}–{timeRange.endYear} —— 单国单指标视图，切换仅改变查看对象，无排序含义。
      </p>

      {result.status !== "READY" ? (
        <BlockedBlock result={result} />
      ) : (
        <section className="mp-block">
          <div className="mp-labels">
            {result.series.mandatoryLabels.slice(0, 6).map((l) => (
              <span className="mp-label" key={l}>
                {LABEL_ZH[l] ?? l}
              </span>
            ))}
          </div>
          <div
            className="mp-chart"
            ref={chartRef}
            role="img"
            aria-label={buildMainlineAriaSummary(filteredSeries.status === "READY" ? filteredSeries.series : result.series)}
          />
          <p className="mp-sr-summary">
            {filteredSeries.status === "READY"
              ? buildMainlineAriaSummary(filteredSeries.series)
              : buildMainlineAriaSummary(result.series)}
          </p>
          <IdentityPanel series={result.series} />
          <SemanticContractPanel metricKey={result.series.metricKey} />
          {result.series.negativeYears.length > 0 && (
            <p className="mp-note">
              负值年份（真实记录，保号渲染于零轴下方）：{result.series.negativeYears.join("、")}
            </p>
          )}
          {result.series.warnings.map((w) => (
            <p className="mp-note" key={w}>{w}</p>
          ))}

          {/* 数据表（17D.7） */}
          <details className="mp-data">
            <summary>数据表（{timeRange.startYear}–{timeRange.endYear}，{filteredSeries.status === "READY" ? filteredSeries.series.observedCount : 0} 个有效观测）</summary>
            <div className="mp-table-wrap">
              <table className="mp-table">
                <thead>
                  <tr>
                    <th>年份</th>
                    <th>数值</th>
                    <th>状态</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSeries.status === "READY" &&
                    filteredSeries.series.points.map((p) => (
                      <tr key={p.year}>
                        <td>{p.year}</td>
                        <td className={p.value === null ? "mp-null" : ""}>
                          {p.value === null ? "缺失" : Number(p.value).toFixed(2)}
                        </td>
                        <td>{p.value === null ? "missing" : p.status}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </details>

          {/* 确定性导出（17D.8）：同一视图状态 → 同一 contentDigest */}
          {exportEnvelope && (
            <div className="mp-exports">
              <button
                className="mp-btn"
                type="button"
                onClick={() =>
                  downloadBlob(
                    serializeCsv(exportEnvelope, false),
                    `${country}-${metric}-${timeRange.startYear}-${timeRange.endYear}-${exportEnvelope.contentDigest}.csv`,
                    "text/csv;charset=utf-8",
                  )
                }
              >
                导出 CSV
              </button>
              <button
                className="mp-btn"
                type="button"
                onClick={() =>
                  downloadBlob(
                    serializeJson(exportEnvelope, false),
                    `${country}-${metric}-${timeRange.startYear}-${timeRange.endYear}-${exportEnvelope.contentDigest}.json`,
                    "application/json;charset=utf-8",
                  )
                }
              >
                导出 JSON
              </button>
              <span className="mp-digest">
                内容指纹 <code>{exportEnvelope.contentDigest}</code>（{exportEnvelope.digestAlgorithm}）
                —— 只由数据内容与视图状态决定，与导出时刻无关。
              </span>
            </div>
          )}

          {/* 可复现链接（17D.8） */}
          <div className="mp-share">
            <label htmlFor="mp-share-query">可复现视图参数：</label>
            <input id="mp-share-query" className="mp-share-input" readOnly value={`?${shareQuery}`} />
            <span className="mp-note">
              把这段 query 附在页面地址后即可精确复现当前图；参数非法时会显式拦截，不会静默回退。
            </span>
          </div>

          <MethodBoundary series={result.series} />
        </section>
      )}

      <footer className="mp-footer">
        <p>
          数据链路：realDataset.curated → 统一只读 typed adapter → layer-native series → 本视图。
          不经过 scoreDBByMode / realScoring / DEFAULT_WEIGHTS / composite / candleService /
          CandlestickChart / Bridge1。Layer 3（发展兑现）仍为 Research Lab，不在本入口。
        </p>
      </footer>
    </section>
  );
}
