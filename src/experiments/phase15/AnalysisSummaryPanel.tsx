/**
 * Phase 15 — 国家分析摘要面板（实验原型，隔离于正式产品逻辑）。
 *
 * 仅通过受控开关 showAnalysisSummary（默认 false）接入 Dashboard；不强制正式集成。
 * 内容完全由 src/services/phase15/analysisWorkflow 的规则驱动，区分：
 *   数据事实 / 描述关系 / 合理推断 / 未验证机制；
 * 不生成优劣评分、排名、预测、因果结论或 NDRI。
 */
import { useMemo, useState } from "react";
import { useStore } from "../../store";
import { useCandles } from "../../hooks/useCandles";
import { buildAnalysisSummary, type AnalysisSummary, type SummaryItem, type WorkflowStep } from "../../services/phase15/analysisWorkflow";
import { COUNTRIES } from "../../data/countries";

const CATEGORY_LABEL: Record<SummaryItem["category"], string> = {
  dataFact: "数据事实",
  descriptiveRelation: "描述关系",
  reasonableInference: "合理推断",
  unverifiedMechanism: "未验证机制",
};

const CATEGORY_COLOR: Record<SummaryItem["category"], string> = {
  dataFact: "#7fd1c4",
  descriptiveRelation: "#9b8cff",
  reasonableInference: "#f6c343",
  unverifiedMechanism: "#e35d6a",
};

function StepBadge({ step }: { step: WorkflowStep }) {
  if (step.researchOnly) return <span className="tag" style={{ color: "#9b8cff" }}>研究模式</span>;
  if (step.required) return <span className="tag" style={{ color: "#2ecc71" }}>必需</span>;
  return <span className="tag" style={{ color: "#8a97a8" }}>可选</span>;
}

function ItemList({ items, collapsible }: { items: SummaryItem[]; collapsible?: boolean }) {
  const [open, setOpen] = useState(!collapsible);
  if (items.length === 0) return <p className="tiny faint">（无条目）</p>;
  if (!open) {
    return (
      <button className="link tiny" onClick={() => setOpen(true)}>
        展开 {items.length} 条摘要（含可追溯来源）
      </button>
    );
  }
  return (
    <ul className="summary-items">
      {items.map((it, i) => (
        <li key={i} className="tiny">
          <span
            className="cat-dot"
            title={CATEGORY_LABEL[it.category]}
            style={{ background: CATEGORY_COLOR[it.category] }}
          />
          <span>{it.text}</span>
          <span className="faint" style={{ marginLeft: 6, fontSize: 9 }}>
            〔{CATEGORY_LABEL[it.category]}｜{it.sourceIndicator}·{it.sourceField}·{it.calcRule}·{it.timeWindow}〕
          </span>
        </li>
      ))}
    </ul>
  );
}

export function AnalysisSummaryPanel() {
  const config = useStore((s) => s.config);
  const datasetMode = useStore((s) => s.datasetMode);
  const primary = config.countryCodes[0];
  const candles = useCandles(primary);

  const summary: AnalysisSummary | null = useMemo(() => {
    if (candles.length === 0) return null;
    return buildAnalysisSummary(primary, candles, config.candlePeriod, datasetMode);
  }, [primary, candles, config.candlePeriod, datasetMode]);

  if (!summary) {
    return (
      <div className="analysis-summary" aria-label="国家分析摘要面板（实验）">
        <div className="empty tiny faint">分析摘要：当前无可用蜡烛数据。</div>
      </div>
    );
  }

  const countryName = COUNTRIES.find((c) => c.code === primary)?.name ?? primary;

  return (
    <div className="analysis-summary" aria-label="国家分析摘要面板（实验）">
      <div className="summary-head">
        <b>国家分析摘要（实验原型）</b>
        <span className="faint tiny">
          {countryName}｜{summary.period} 年｜{summary.datasetMode}
        </span>
      </div>

      <div className="summary-block">
        <h4>推荐分析步骤</h4>
        <ol className="summary-steps">
          {summary.steps.map((s) => (
            <li key={s.id}>
              <StepBadge step={s} />
              <span className="tiny">{s.title}</span>
              {!s.available && <span className="faint tiny">（当前不可用）</span>}
              <div className="faint tiny">{s.hint}</div>
            </li>
          ))}
        </ol>
      </div>

      <div className="summary-block">
        <h4>趋势（第三步）</h4>
        <p className="tiny faint">
          局部高点：{summary.trend.localHighYears.join("、") || "—"}　局部低点：{summary.trend.localLowYears.join("、") || "—"}
        </p>
        <ItemList items={summary.trend.items} />
      </div>

      <div className="summary-block">
        <h4>联合动能状态（第四步）</h4>
        <p className="tiny faint">
          最近状态：{summary.jointState.latestState} {summary.jointState.latestStateLabel}　
          {summary.jointState.recentChange}
        </p>
        <ItemList items={summary.jointState.items} />
      </div>

      <div className="summary-block">
        <h4>固定资本形成（第五步，按需）</h4>
        {!summary.capitalFormation.allowed ? (
          <p className="tiny faint">模拟模式下已隐藏（真实 WDI 不与模拟 K 线并置）。</p>
        ) : !summary.capitalFormation.available ? (
          <p className="tiny faint">该周期无可用资本形成数据。</p>
        ) : (
          <ItemList items={summary.capitalFormation.items} collapsible />
        )}
      </div>

      <div className="summary-block">
        <h4>危机 / 恢复节点（第六步）</h4>
        {summary.crisisRecovery.length === 0 ? (
          <p className="tiny faint">该周期未识别到危机/恢复阶段标签。</p>
        ) : (
          <ul className="summary-items">
            {summary.crisisRecovery.map((n, i) => (
              <li key={i} className="tiny">
                <span
                  className="cat-dot"
                  style={{ background: n.type === "crisis" ? "#e35d6a" : "#2ecc71" }}
                />
                <b>{n.year}</b> {n.type === "crisis" ? "危机" : "恢复"}：{n.label}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="summary-block">
        <h4>分析限制（第七步）</h4>
        <ItemList items={summary.limitations} collapsible />
      </div>
    </div>
  );
}
