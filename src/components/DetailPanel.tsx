import { useStore } from "../store";
import { useCandles } from "../hooks/useCandles";
import { INDICATORS, INDICATORS_BY_DIMENSION } from "../data/indicators";
import { getApprovedIndicators } from "../data/real";
import { DIMENSION_MAP, REGIME_META, TREND_META, CONFIDENCE_META } from "../config";
import { ConfidenceBadge, CoverageBadge } from "./DataQualityBadge";
import { DimensionRadar } from "./DimensionRadar";
import { ContributionChart } from "./ContributionChart";
import { COUNTRIES } from "../data/countries";
import { MODE_HINTS } from "./labels";
import type { ComparisonMode } from "../models/analysis";
import type { VolumeBreakdown } from "../models/candle";

const MODE_SHORT: Record<ComparisonMode, string> = {
  historicalSelf: "本国历史",
  pilotCrossSection: "四国横截",
  globalPeers: "全球同年",
  regionalPeers: "区域",
  developmentPeers: "同阶段",
};

const VOL_COMPONENTS: { key: keyof VolumeBreakdown; label: string }[] = [
  { key: "economicVolatility", label: "经济波动" },
  { key: "policyChangeIntensity", label: "政策变革" },
  { key: "institutionalChangeIntensity", label: "制度变革" },
  { key: "externalShockIntensity", label: "外部冲击" },
  { key: "industrialTransformation", label: "产业转型" },
  { key: "socialMobilizationIntensity", label: "社会动员" },
];

export function DetailPanel() {
  const config = useStore((s) => s.config);
  const db = useStore((s) => s.db);
  const datasetMode = useStore((s) => s.datasetMode);
  const pilotMeta = useStore((s) => s.pilotMeta);
  const primary = config.countryCodes[0];
  const candles = useCandles(primary);

  const candle = candles.find((c) => c.id === config.selectedCandleId) ?? null;
  const country = COUNTRIES.find((c) => c.code === primary);
  const isPilot = datasetMode !== "mock" && !!pilotMeta;
  const isRealPilot = datasetMode === "realPilot" && !!pilotMeta;

  if (!candle) {
    return (
      <aside className="detail">
        <div className="empty">
          点击中央任意一根 K 线，<br />查看该时期的阶段结论、维度得分、贡献分解、指标明细与历史事件。
        </div>
      </aside>
    );
  }

  const startScore = db?.byCountry[primary]?.[candle.startYear - 1950];
  const endScore = db?.byCountry[primary]?.[candle.endYear - 1950];

  // Pilot 模式使用真实注册表的已批准指标（6 个）；mock 模式使用 33 个演示指标。
  // 两者均通过 scoreDB.indicators[ind.id] 取数，保证隔离、不 hybrid。
  const indicatorRows = isPilot
    ? getApprovedIndicators().map((ind) => {
        const id = ind.id;
        const s = startScore?.indicators[id];
        const e = endScore?.indicators[id];
        return {
          id,
          name: ind.displayNameZh,
          unit: ind.unit,
          wpct: "",
          s,
          e,
          statusStart: pilotMeta!.curated[id]?.[primary]?.[candle.startYear]?.status,
          statusEnd: pilotMeta!.curated[id]?.[primary]?.[candle.endYear]?.status,
          src: pilotMeta!.sources[id],
        };
      })
    : INDICATORS.map((ind) => {
        const id = ind.id;
        const s = startScore?.indicators[id];
        const e = endScore?.indicators[id];
        const dimInds = INDICATORS_BY_DIMENSION[ind.dimension] ?? [];
        const wsum = dimInds.reduce((a, b) => a + b.defaultWeight, 0);
        return {
          id,
          name: ind.name,
          unit: "",
          wpct: ((ind.defaultWeight / wsum) * 100).toFixed(0),
          s,
          e,
          statusStart: undefined,
          statusEnd: undefined,
          src: undefined,
        };
      });

  const hasGap = candle.validDataStartYear > candle.startYear || candle.validDataEndYear < candle.endYear;
  const isHistorical = config.comparisonMode === "historicalSelf";
  const zeroValueNote =
    isHistorical && (candle.open <= 0.01 || candle.close <= 0.01)
      ? "提示：相对本国历史得分为 0，表示该指标处于本国参考历史区间的相对低位，不表示该国绝对发展水平为零。"
      : null;

  return (
    <aside className="detail">
      <div className="detail-block">
        <h3>
          {country?.name}｜{candle.startYear}–{candle.endYear}
        </h3>
        <div className="row">
          <span className="badge" style={{ borderColor: TREND_META[candle.trend].color, color: TREND_META[candle.trend].color }}>
            {TREND_META[candle.trend].label}
          </span>
          <span className="badge" style={{ borderColor: "var(--border-2)" }}>{REGIME_META[candle.regime].label}</span>
          <ConfidenceBadge level={candle.confidence} />
          <CoverageBadge coverage={candle.dataCoverage} />
        </div>
        <p className="tiny faint" style={{ marginTop: 6 }}>{REGIME_META[candle.regime].description}</p>
        <p className="tiny faint" style={{ marginTop: 4 }}>{MODE_HINTS[config.comparisonMode]}</p>
        {hasGap && (
          <p className="tiny faint" style={{ marginTop: 4 }}>
            ⚠ 本周期有效数据区间：{candle.validDataStartYear}–{candle.validDataEndYear}（{candle.startYear}–{candle.endYear} 内存在无数据年份，未以缺失值当作 0）。
          </p>
        )}
        {zeroValueNote && <p className="tiny faint" style={{ marginTop: 4 }}>{zeroValueNote}</p>}
      </div>

      <div className="detail-block">
        <h3>阶段结论</h3>
        <p className="note">{candle.stageNote}</p>
        <div style={{ marginTop: 6 }}>
          {candle.regimeReasons.map((r, i) => (
            <p key={i} className="tiny faint">• {r}</p>
          ))}
        </div>
      </div>

      <div className="detail-block">
        <h3>阶段识别证据</h3>
        <p className="tiny">
          <b>匹配规则：</b>
          {candle.regimeEvidence.matchedRules.length ? candle.regimeEvidence.matchedRules.join("；") : "（无）"}
        </p>
        {candle.regimeEvidence.supportingMetrics.length > 0 && (
          <p className="tiny faint">
            <b>支撑指标：</b>
            {candle.regimeEvidence.supportingMetrics
              .map((m) => `${m.metric}=${m.value.toFixed(1)}（阈值 ${m.threshold}）`)
              .join("，")}
          </p>
        )}
        {candle.regimeEvidence.conflictingEvidence.length > 0 && (
          <p className="tiny faint">
            <b>冲突/不足：</b>
            {candle.regimeEvidence.conflictingEvidence.join("；")}
          </p>
        )}
        <p className="tiny faint">证据置信：{candle.regimeEvidence.confidence.toFixed(2)}</p>
      </div>

      <div className="detail-block">
        <h3>维度雷达（期末状态）</h3>
        <DimensionRadar dims={candle.dimensionScores} />
      </div>

      <div className="detail-block">
        <h3>贡献分解（Open→Close）</h3>
        <ContributionChart contributions={candle.contributions} />
        <p className="tiny faint" style={{ marginTop: 4 }}>
          各维度贡献之和 ≈ Close − Open（归一化权重近似），仅为相关贡献提示，非严格残差分解。
        </p>
      </div>

      {!isRealPilot && (
        <div className="detail-block">
          <h3>Volume 构成（结构变化强度）</h3>
          <div className="tiny">
            {VOL_COMPONENTS.map(({ key, label }) => {
              const v = candle.volumeBreakdown[key];
              return (
                <div className="kv" key={key} style={{ gap: 6 }}>
                  <span className="k" style={{ flex: 1 }}>{label}</span>
                  <span style={{ minWidth: 36, textAlign: "right", fontFamily: "var(--mono)" }}>{v.toFixed(0)}</span>
                  <span style={{ display: "inline-block", width: 70, height: 6, background: "var(--border)", borderRadius: 3, overflow: "hidden" }}>
                    <span style={{ display: "inline-block", width: `${v}%`, height: "100%", background: "var(--accent)" }} />
                  </span>
                </div>
              );
            })}
          </div>
          <p className="tiny faint" style={{ marginTop: 4 }}>
            Volume = 经济波动·0.30 + 经济标准差·0.30 + 事件强度聚合·0.40；事件强度由上方各成分聚合（部分为演示映射）。
          </p>
        </div>
      )}

      <div className="detail-block">
        <h3>指标明细</h3>
        <div className="tiny" style={{ maxHeight: 240, overflowY: "auto" }}>
          <div className="kv" style={{ borderBottom: "1px solid var(--border)" }}>
            <span className="k">指标</span>
            <span>起→末（原始 / 标准化）</span>
          </div>
          {indicatorRows.map(({ id, name, unit, wpct, s, e, statusStart, statusEnd, src }) => {
            const audit = e?.audit;
            const auditTag = audit
              ? `${MODE_SHORT[audit.appliedMode]}${audit.appliedMode !== audit.requestedMode ? "↩" : ""} n=${audit.sampleSize}`
              : "";
            return (
              <div className="kv" key={id} style={{ gap: 6 }}>
                <span className="k" style={{ flex: 1 }}>
                  {name}
                  {isPilot ? (
                    <span className="tag" style={{ marginLeft: 4 }}>{unit}</span>
                  ) : (
                    <span className="tag" style={{ marginLeft: 4 }}>{wpct}%</span>
                  )}
                  {audit?.fallbackReason && (
                    <span className="tag" style={{ marginLeft: 4, color: "var(--warn)" }} title={audit.fallbackReason}>回退</span>
                  )}
                </span>
                <span style={{ textAlign: "right", fontFamily: "var(--mono)" }}>
                  {s?.raw == null ? "—" : fmt(s.raw)} → {e?.raw == null ? "—" : fmt(e.raw)}
                  <br />
                  <span className="faint">
                    {s?.normalized == null ? "—" : s.normalized.toFixed(0)} / {e?.normalized == null ? "—" : e.normalized.toFixed(0)}
                    {e?.estimated ? " ⚠" : ""}
                    {auditTag ? ` · ${auditTag}` : ""}
                  </span>
                  {isPilot && src && (
                    <span className="faint" style={{ display: "block" }}>
                      来源 {src.sourceName} · {src.seriesCode} · vintage {src.vintage}
                      <br />
                      状态 起 {statusStart ?? "?"} → 末 {statusEnd ?? "?"}
                      {src.snapshotHash && (
                        <>
                          <br />
                          快照哈希 {src.snapshotHash.slice(0, 12)}…（manifest.combinedSha256）
                        </>
                      )}
                      {src.requestUrl && (
                        <>
                          <br />
                          请求 {src.requestUrl.replace("&page=1", "")}
                        </>
                      )}
                      {(statusStart === "missing" || statusEnd === "missing") && (
                        <span className="tag" style={{ marginLeft: 4, color: "var(--warn)" }} title="该年官方未报告，缺失≠0、不插值">
                          缺失
                        </span>
                      )}
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
        {isRealPilot ? (
          <p className="tiny faint" style={{ marginTop: 4 }}>
            ⚠ 真实数据 Pilot：数值来自 World Bank 官方 WDI 接口实际抓取（vintage {pilotMeta.vintage}），逐页 SHA-256 落盘可复现。状态 officialUnspecified=官方未区分观测/估算、missing=官方未报告（缺失≠0、不插值）。标准化按本国历史 / 同年四国横截面。仅四国六指标，禁止用于排名或评价。
          </p>
        ) : isPilot ? (
          <p className="tiny faint" style={{ marginTop: 4 }}>
            ⚠ 离线 Fixture：合成 World Bank WDI 结构样本（非权威），仅验证 Provider → 快照 → 解析 → 评分 → K 线 链路。状态与真实同构（officialUnspecified / missing），但数值为假。禁止用于任何真实排名、评价或对外发布。
          </p>
        ) : (
          <p className="tiny faint" style={{ marginTop: 4 }}>
            ⚠ 估算/插值数据；标准化按当前比较模式。标准化参考：本国历史（纵向）/ 全球同年（横截面）；区域·同阶段样本不足时回退全球同年（↩）。
          </p>
        )}
      </div>

      <div className="detail-block">
        <h3>历史事件（{candle.events.length}）</h3>
        {candle.events.length === 0 && <p className="tiny faint">本周期无绑定事件。</p>}
        {candle.events
          .slice()
          .sort((a, b) => a.year - b.year)
          .map((ev) => (
            <div key={ev.id} style={{ marginBottom: 6 }}>
              <div className="tiny">
                <b>{ev.year}</b> {ev.title}
                {ev.disputed && <span className="tag" style={{ marginLeft: 4, color: "var(--warn)" }}>争议</span>}
              </div>
              <div className="tiny faint">{ev.description}</div>
            </div>
          ))}
      </div>

      <div className="detail-block">
        <h3>风险提示</h3>
        {candle.risks.length === 0 && <p className="tiny faint">未发现明显风险信号。</p>}
        {candle.risks.map((r, i) => (
          <div className="risk" key={i}>{r}</div>
        ))}
      </div>
    </aside>
  );
}

function fmt(x: number): string {
  if (Math.abs(x) >= 100) return x.toFixed(0);
  if (Math.abs(x) >= 10) return x.toFixed(1);
  return x.toFixed(2);
}
