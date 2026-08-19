/**
 * Phase 17D.7 — 跨国描述比较实验层视图。
 *
 * 设计原则（预注册冻结）：
 *  - 默认关闭（opt-in gate），用户主动进入；
 *  - 仅显示通过可比性门禁的指标；
 *  - 四国固定顺序（CHN → USA → JPN → IND），不排序；
 *  - small multiples 共享 Y 轴范围，不标准化、不索引化；
 *  - 不排名、不评分、不复合、无因果解释；
 *  - 时间范围过滤不修改原值；
 *  - 数据表 + CSV/JSON 导出 + 来源引用。
 */

import { useEffect, useMemo, useRef, useState } from "react";
import * as echarts from "echarts";
import type { MainlineMetric } from "../phase17d6/mainlineTypes";
import { MAINLINE_COUNTRY_NAMES_ZH, METRIC_TO_LAYER } from "../phase17d6/mainlineTypes";
import type { TimeRange } from "./comparisonTypes";
import { COMPARISON_COUNTRIES, DECADE_PRESETS } from "./comparisonTypes";
import type { ComparisonCountry } from "./comparisonTypes";
import { auditAllMetrics, comparableMetrics } from "./comparabilityAudit";
import { buildComparisonAriaSummary, buildComparisonSeries } from "./comparisonAdapter";
import type { ComparisonSeries } from "./comparisonTypes";
import {
  buildCitationSummary,
  exportComparisonCSV,
  exportComparisonJSON,
} from "./comparisonExports";
import { evaluateComparability } from "../phase17d8/comparabilityStress";
import { buildMandatoryWarnings } from "../phase17d8/indicatorSemanticContract";
import "./comparisonLabView.css";

/** 17D.8 五档可比性判定的中文转述（事实描述，不是评级） */
const VERDICT_ZH: Record<string, string> = {
  COMPARABLE_FOR_DESCRIPTIVE_VIEW: "可用于描述性对照（身份、单位、来源、版本、覆盖均一致）",
  COMPARABLE_WITH_COVERAGE_LIMITATION: "可对照，但存在覆盖限制（重叠区偏短或个别年份缺失）",
  COMPARABLE_WITH_SEMANTIC_WARNING: "可对照，但存在语义注意事项（需按结构含义解读）",
  PARTIALLY_COMPARABLE: "仅部分可对照（存在身份或版本差异，结论需限定）",
  NOT_COMPARABLE: "不可对照（关键身份门禁未通过）",
};

const METRIC_LABELS_ZH: Record<string, string> = {
  gdpPerCapita: "人均实际GDP",
  lifeExpectancy: "预期寿命",
  infantMortality: "婴儿死亡率",
  fertilityRate: "总和生育率",
  gdpGrowth: "实际GDP增长率",
  industryShare: "工业增加值占GDP",
};

const COUNTRY_WARNING_ZH: Record<string, string> = {
  infantMortality:
    "注意：婴儿死亡率为反向指标（数值越低、通常婴儿存活状况越好）。本视图不据此进行优劣判断。",
};

/** 构造 small multiples 的共享 echarts option（一个 chart 实例渲染四个子图需拆为 4 实例） */
function buildSmallMultipleOption(
  series: ComparisonSeries,
  country: ComparisonCountry,
  sharedYMin: number,
  sharedYMax: number,
): echarts.EChartsOption {
  const isLayer2 = METRIC_TO_LAYER[series.metricKey] === "L2_DEVELOPMENT_MOMENTUM";
  const name = MAINLINE_COUNTRY_NAMES_ZH[country];
  const pts = series.points
    .filter((p) => p[country] !== null)
    .map((p) => [String(p.year), p[country]]) as [string, number][];

  const baseGrid = { left: 56, right: 16, top: 28, bottom: 32 };

  if (isLayer2) {
    return {
      backgroundColor: "transparent",
      grid: baseGrid,
      tooltip: { trigger: "axis", valueFormatter: (v: any) => `${Number(v).toFixed(2)} %` },
      xAxis: {
        type: "category",
        name: "年份",
        nameLocation: "middle" as const,
        nameGap: 28,
        data: series.points.map((p) => String(p.year)),
        axisLabel: { color: "#9aa4b2", fontSize: 10 },
      },
      yAxis: {
        type: "value",
        name: "%",
        axisLabel: { color: "#9aa4b2", fontSize: 10 },
        splitLine: { lineStyle: { color: "rgba(154,164,178,0.1)" } },
        axisLine: { show: true, lineStyle: { color: "#9aa4b2" } },
      },
      series: [
        {
          name: `${name}`,
          type: "bar",
          data: pts,
          barMaxWidth: 16,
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

  return {
    backgroundColor: "transparent",
    grid: baseGrid,
    tooltip: { trigger: "axis", valueFormatter: (v: any) => `${Number(v).toFixed(2)} ${series.unit}` },
    xAxis: {
      type: "category",
      name: "年份",
      nameLocation: "middle" as const,
      nameGap: 28,
      data: series.points.map((p) => String(p.year)),
      axisLabel: { color: "#9aa4b2", fontSize: 10 },
    },
    yAxis: {
      type: "value",
      name: series.unit,
      axisLabel: { color: "#9aa4b2", fontSize: 10 },
      splitLine: { lineStyle: { color: "rgba(154,164,178,0.1)" } },
      min: sharedYMin,
      max: sharedYMax,
    },
    series: [
      {
        name: `${name}`,
        type: "line",
        data: pts,
        connectNulls: false,
        showSymbol: false,
        lineStyle: { width: 2, color: "#4c9aff" },
        itemStyle: { color: "#4c9aff" },
      },
    ],
  };
}

function useSmallMultipleCharts(
  options: (echarts.EChartsOption | null)[],
): React.RefObject<HTMLDivElement | null>[] {
  const refs = COMPARISON_COUNTRIES.map(() => useRef<HTMLDivElement | null>(null));
  useEffect(() => {
    const charts: echarts.ECharts[] = [];
    refs.forEach((ref, i) => {
      if (!ref.current || !options[i]) return;
      const chart = echarts.init(ref.current);
      chart.setOption(options[i]!);
      charts.push(chart);
    });
    const onResize = () => charts.forEach((c) => c.resize());
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      charts.forEach((c) => c.dispose());
    };
  }, [options]);
  return refs;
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

export function ComparisonLabView() {
  const [enabled, setEnabled] = useState(false);
  const [metric, setMetric] = useState<MainlineMetric>("gdpPerCapita");
  const [timeRange, setTimeRange] = useState<TimeRange>({ startYear: 2000, endYear: 2023 });

  const audits = useMemo(() => auditAllMetrics(), []);
  const compMetrics = useMemo(() => comparableMetrics(audits), [audits]);
  // 17D.8：独立实现的可比性判定 + 比较场景强制警示（与 17D.7 审计相互印证）
  const stressEvaluation = useMemo(() => evaluateComparability(metric), [metric]);
  const comparisonWarnings = useMemo(
    () => buildMandatoryWarnings(metric, { comparisonMode: true }),
    [metric],
  );
  const result = useMemo(
    () => (enabled ? buildComparisonSeries(metric, timeRange) : null),
    [enabled, metric, timeRange],
  );

  // 计算共享 Y 范围
  const sharedYRange = useMemo(() => {
    if (!result || "blocked" in result || !result.series) return { min: 0, max: 100 } as const;
    const allVals = COMPARISON_COUNTRIES.flatMap((c) =>
      result.series.points.map((p) => p[c]).filter((v) => v !== null),
    ) as number[];
    if (allVals.length === 0) return { min: 0, max: 100 };
    const min = Math.min(...allVals);
    const max = Math.max(...allVals);
    const pad = (max - min) * 0.08 || 1;
    return { min: min - pad, max: max + pad };
  }, [result]);

  const chartOptions = useMemo(() => {
    if (!result || "blocked" in result || !result.series) return COMPARISON_COUNTRIES.map(() => null);
    return COMPARISON_COUNTRIES.map((c) =>
      buildSmallMultipleOption(result.series, c, sharedYRange.min, sharedYRange.max),
    );
  }, [result, sharedYRange]);

  const chartRefs = useSmallMultipleCharts(chartOptions);

  // 数据表
  const tableRows = useMemo(() => {
    if (!result || "blocked" in result || !result.series) return [];
    return result.series.points.filter(
      (p) => p.year >= timeRange.startYear && p.year <= timeRange.endYear,
    );
  }, [result, timeRange]);

  return (
    <section className="cv-root" aria-label="跨国描述比较（实验）">
      <header className="cv-header">
        <h3>跨国描述比较（实验）</h3>
        <p className="cv-disclaimer">
          本区域为独立实验层：固定四国顺序、不排名、不标准化、不评分。
          仅展示通过可比性门禁（同指标代码、同单位、同来源、同版本）的真实指标。
          <strong>默认关闭，需主动启用。</strong>
        </p>
      </header>

      {!enabled ? (
        <div className="cv-gate">
          <p>跨国描述比较实验当前处于关闭状态。</p>
          <p>启用后将展示同一真实指标在 CHN / USA / JPN / IND 四国间的描述性曲线（small multiples），
          固定国家顺序，不排序，不排名，不构成优劣判断。</p>
          <p><strong>该实验不同于"国家排名"或"发展评价"，仅用于观察同一指标下四国的长期数据和覆盖差异。</strong></p>
          <button type="button" className="cv-btn cv-btn-enter" onClick={() => setEnabled(true)}>
            进入跨国描述比较实验
          </button>
        </div>
      ) : (
        <>
          <div className="cv-selector" role="radiogroup" aria-label="选择比较指标（仅通过可比性门禁的指标）">
            <span className="cv-caption">比较指标：</span>
            {compMetrics.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={metric === m}
                className={metric === m ? "cv-opt cv-opt-active" : "cv-opt"}
                onClick={() => setMetric(m)}
              >
                {METRIC_LABELS_ZH[m] ?? m}
              </button>
            ))}
            {compMetrics.length === 0 && (
              <span className="cv-note">无指标通过完整可比性门禁</span>
            )}
          </div>

          {/* 时间范围 */}
          <div className="cv-time">
            <span className="cv-caption">时间范围：</span>
            <select aria-label="起始年份" value={timeRange.startYear} onChange={(e) => setTimeRange((t) => ({ ...t, startYear: Number(e.target.value) }))}>
              {Array.from({ length: 2023 - 2000 + 1 }, (_, i) => 2000 + i).map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <span> – </span>
            <select aria-label="结束年份" value={timeRange.endYear} onChange={(e) => setTimeRange((t) => ({ ...t, endYear: Number(e.target.value) }))}>
              {Array.from({ length: 2023 - 2000 + 1 }, (_, i) => 2000 + i).map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            {DECADE_PRESETS.filter((p) => p.label !== "全部可用").slice(0, 3).map((p) => (
              <button
                key={p.label}
                type="button"
                className="cv-btn-sm"
                onClick={() => setTimeRange({ startYear: p.start, endYear: p.end })}
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              className="cv-btn-sm"
              onClick={() => setTimeRange({ startYear: 2000, endYear: 2023 })}
            >
              重置
            </button>
          </div>

          <p className="cv-current" aria-live="polite">
            当前：{METRIC_LABELS_ZH[metric] ?? metric} · {timeRange.startYear}–{timeRange.endYear} 年
            · 固定四国顺序（中国、美国、日本、印度），不排序，不排名，不标准化。
          </p>

          {result && !("blocked" in result) && (
            <>
              {COUNTRY_WARNING_ZH[metric] && (
                <p className="cv-note cv-warn">{COUNTRY_WARNING_ZH[metric]}</p>
              )}

              {/* 17D.8 可比性判定（独立实现，五档如实展示，不隐藏降级） */}
              <section className="cv-verdict" aria-label="可比性判定">
                <p className="cv-verdict-line">
                  可比性判定：<code>{stressEvaluation.verdict}</code> ——{" "}
                  {VERDICT_ZH[stressEvaluation.verdict] ?? stressEvaluation.verdict}
                </p>
                <p className="cv-note">
                  重叠区间：
                  {stressEvaluation.overlapStart === null || stressEvaluation.overlapEnd === null
                    ? "无四国共同覆盖区间"
                    : `${stressEvaluation.overlapStart}–${stressEvaluation.overlapEnd}（${stressEvaluation.overlapLen} 年）`}
                  ；指标代码 {stressEvaluation.seriesCode} · 单位 {stressEvaluation.unit} · 版本{" "}
                  {stressEvaluation.vintages.join("/")}
                </p>
                {stressEvaluation.reasons.length > 0 && (
                  <ul className="cv-verdict-reasons">
                    {stressEvaluation.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                )}
                <ul className="cv-warnings">
                  {comparisonWarnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </section>

              <div className="cv-labels">
                {["CROSS_COUNTRY_DESCRIPTIVE_LAB", "NOT_RANKING", "FIXED_COUNTRY_ORDER", "RAW_VALUES_NO_NORMALIZATION", "NOT_FINANCIAL_CANDLE", "NO_COMPOSITE"].map((l) => (
                  <span className="cv-label" key={l}>{l}</span>
                ))}
              </div>

              {/* Small multiples grid */}
              <div className="cv-small-multiples" role="img" aria-label={buildComparisonAriaSummary(result.series)}>
                {COMPARISON_COUNTRIES.map((c, i) => (
                  <div className="cv-cell" key={c}>
                    <div className="cv-cell-title">{MAINLINE_COUNTRY_NAMES_ZH[c]}（{c}）</div>
                    <div className="cv-cell-chart" ref={chartRefs[i] as unknown as React.Ref<HTMLDivElement>} style={{ width: "100%", height: 260 }} />
                  </div>
                ))}
              </div>

              <p className="cv-sr-summary">{buildComparisonAriaSummary(result.series)}</p>

              {/* 数据表 */}
              <details className="cv-data-section">
                <summary>数据表（{timeRange.startYear}–{timeRange.endYear}，四国固定顺序）</summary>
                <div className="cv-table-wrap">
                  <table className="cv-table">
                    <thead>
                      <tr>
                        <th>年份</th>
                        <th>中国</th>
                        <th>美国</th>
                        <th>日本</th>
                        <th>印度</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tableRows.map((row) => (
                        <tr key={row.year}>
                          <td>{row.year}</td>
                          {COMPARISON_COUNTRIES.map((c) => {
                            const v = row[c];
                            return (
                              <td key={c} className={v === null ? "cv-null" : ""}>
                                {v === null ? "缺失" : typeof v === "number" ? Number(v).toFixed(2) : String(v)}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>

              {/* 导出 */}
              <div className="cv-exports">
                <button
                  type="button"
                  className="cv-btn"
                  onClick={() => downloadBlob(exportComparisonCSV(result.series, timeRange), `comparison-${metric}.csv`, "text/csv;charset=utf-8")}
                >
                  导出比较 CSV
                </button>
                <button
                  type="button"
                  className="cv-btn"
                  onClick={() => downloadBlob(exportComparisonJSON(result.series, timeRange), `comparison-${metric}.json`, "application/json;charset=utf-8")}
                >
                  导出比较 JSON
                </button>
              </div>

              {/* 可比性说明 */}
              <details className="cv-method">
                <summary>可比性说明与实验边界</summary>
                <p>指标代码：{result.series.seriesCode} · 单位：{result.series.unit} · 来源：{result.series.sourceName}（{result.series.vintage}，{result.series.license}）</p>
                <ul>
                  <li>四国均使用同一 World Bank WDI 指标代码和同一 vintage，可进行描述性对比。</li>
                  <li>国家顺序固定在 CHN → USA → JPN → IND，不按任何数值排序。</li>
                  <li>不标准化、不索引化（例如 2000=100）、不 z-score、不计算加权综合。</li>
                  <li>仅描述四国各自的原值趋势，不构成"领先/落后"、"最好/最差"或任何价值判断。</li>
                  <li>不包含因果解释（例如"因政策导致变化"），仅客观转述数据点。</li>
                  <li>若某年某国数据缺失，该位置留空（gap），不插值、不填充。</li>
                </ul>
                <pre className="cv-citation">{buildCitationSummary(result.series, true)}</pre>
              </details>
            </>
          )}

          {result && "blocked" in result && (
            <section className="cv-blocked" role="status">
              <h4>指标 {metric} 可比性门禁未通过（{result.audit.status}）</h4>
              <p>{result.reason}</p>
            </section>
          )}

          <button type="button" className="cv-btn cv-btn-exit" onClick={() => setEnabled(false)}>
            关闭比较实验
          </button>
        </>
      )}
    </section>
  );
}
