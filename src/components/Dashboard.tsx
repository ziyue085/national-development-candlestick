import { Fragment, useState } from "react";
import { useStore } from "../store";
import { Header } from "./Header";
import { ControlPanel } from "./ControlPanel";
import { CandlestickChart } from "./CandlestickChart";
import { DetailPanel } from "./DetailPanel";
import { IndicatorTrends } from "./IndicatorTrends";
import { EventTimeline } from "./EventTimeline";
import { ComparisonPanel } from "./ComparisonPanel";
import { MethodologyPanel } from "./MethodologyPanel";
import { AnalysisSummaryPanel } from "../experiments/phase15/AnalysisSummaryPanel";
import { Layer1RealTrendView } from "../experiments/phase17d3/Layer1RealTrendView";
import { Layer2MomentumView } from "../experiments/phase17d4/Layer2MomentumView";
import { FourCountryView } from "../experiments/phase17d5/FourCountryView";
import { MainlinePilotView } from "../mainline/phase17d6/MainlinePilotView";
import { ComparisonLabView } from "../mainline/phase17d7/ComparisonLabView";
import { getCompositeScoreLabel } from "../utils/labels";

// 底部研究 Tab 按研究功能归类（而非按开发历史堆砌）。
const TAB_GROUPS: { label: string; tabs: { id: string; label: string; experimental?: boolean }[] }[] = [
  {
    label: "数据探索",
    tabs: [
      { id: "trends", label: "指标趋势" },
      { id: "events", label: "历史事件" },
      { id: "compare", label: "国家对比" },
    ],
  },
  {
    label: "真实主线",
    tabs: [{ id: "mainline", label: "真实主线 Pilot" }],
  },
  {
    label: "跨国比较",
    tabs: [{ id: "crossCountry", label: "跨国比较", experimental: true }],
  },
  {
    label: "实验模型",
    tabs: [{ id: "research", label: "研究实验", experimental: true }],
  },
  {
    label: "方法论",
    tabs: [{ id: "method", label: "方法论" }],
  },
];

function Dashboard() {
  const [tab, setTab] = useState("trends");
  const dbLoading = useStore((s) => s.dbLoading);
  const error = useStore((s) => s.error);
  const datasetMode = useStore((s) => s.datasetMode);
  const pilotMeta = useStore((s) => s.pilotMeta);
  const showAnalysisSummary = useStore((s) => s.config.showAnalysisSummary);

  const coverage = pilotMeta?.coverageAudit;
  const coverageText =
    coverage
      ? `Pilot 指标范围权重覆盖率 ${(coverage.originalWeightCoverage * 100).toFixed(0)}%、实际有效观测权重覆盖率 ${(coverage.effectiveWeightCoverage * 100).toFixed(0)}%（仅覆盖 ${coverage.partialDimensions.length} 个维度，缺 ${coverage.missingDimensions.length} 个维度）`
      : "";

  return (
    <div className="app">
      {datasetMode === "realPilot" ? (
        <div className="banner banner-pilot">
          <span>
            ⚠ <b>真实数据 Pilot</b>：World Bank WDI 实际抓取（vintage {pilotMeta?.vintage}），逐页 SHA-256 可复现；仅 4 国 6 指标，<b>不代表完整指数 / 排名 / 政策评价</b>。
          </span>
          <details className="banner-details">
            <summary>详细说明</summary>
            <p>{coverageText}。标准化按本国历史 / 同年四国横截面；部分维度无数据，比较模式已锁定。客户端不二次联网。</p>
          </details>
        </div>
      ) : datasetMode === "fixturePilot" ? (
        <div className="banner banner-fixture">
          <span>
            ⚠ <b>离线 Fixture 模式</b>：合成 World Bank WDI 结构样本（非权威数据），仅用于离线验证 Provider → 快照 → 解析 → 评分 → K 线 链路，与真实数据物理隔离。
          </span>
          <details className="banner-details">
            <summary>详细说明</summary>
            <p>禁止用于任何真实排名、评价或对外发布。</p>
          </details>
        </div>
      ) : (
        <div className="banner">
          <span>
            ⚠ 当前为确定性模拟数据，仅用于验证产品结构和交互，不代表真实国家发展评分、排名或历史评价。所有结论可溯源、不预测未来。
          </span>
          <details className="banner-details">
            <summary>详细说明</summary>
            <p>切换到「真实数据 Pilot」可查看 World Bank WDI 实际抓取的可溯源数据。</p>
          </details>
        </div>
      )}
      <Header />
      <div className="body">
        <ControlPanel />
        <main className="main">
          {error && <div className="error">加载错误：{error}</div>}
          <CandlestickChart />
          {showAnalysisSummary && <AnalysisSummaryPanel />}
          {dbLoading && <div className="chart-placeholder">正在构建评分数据库…</div>}
        </main>
        <DetailPanel />
      </div>
      <div className="tabs">
        <div className="tabhead">
          {TAB_GROUPS.map((g) => (
            <Fragment key={g.label}>
              <span className="tabgroup-label">{g.label}</span>
              {g.tabs.map((t) => (
                <button key={t.id} className={tab === t.id ? "active" : ""} onClick={() => setTab(t.id)}>
                  {t.label}
                  {t.experimental && <span className="exp-badge">实验</span>}
                </button>
              ))}
            </Fragment>
          ))}
        </div>
        <div className="tabbody">
          {tab === "trends" && <IndicatorTrends />}
          {tab === "events" && <EventTimeline />}
          {tab === "compare" && <ComparisonPanel />}
          {tab === "mainline" && <MainlinePilotView />}
          {tab === "crossCountry" && <ComparisonLabView />}
          {tab === "research" && <Layer1RealTrendView />}
          {tab === "research" && <Layer2MomentumView />}
          {tab === "research" && <FourCountryView />}
          {tab === "method" && <MethodologyPanel />}
        </div>
      </div>
    </div>
  );
}

export { Dashboard };
export default Dashboard;
