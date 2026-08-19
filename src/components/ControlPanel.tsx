import { useStore } from "../store";
import { DIMENSIONS, DIMENSION_MAP, TREND_META } from "../config";
import { WeightEditor } from "./WeightEditor";
import { COUNTRIES } from "../data/countries";
import { PHASE7_PILOT_COUNTRIES } from "../data/real";
import { CoverageBadge } from "./DataQualityBadge";
import { MODE_HINTS } from "./labels";
import { getCompositeScoreLabel, getCompositeShortLabel } from "../utils/labels";

export function ControlPanel() {
  const config = useStore((s) => s.config);
  const patch = useStore((s) => s.patch);
  const db = useStore((s) => s.db);
  const datasetMode = useStore((s) => s.datasetMode);

  const toggleOverlay = (id: string) => {
    const has = config.overlayDimensions.includes(id);
    patch({
      overlayDimensions: has
        ? config.overlayDimensions.filter((x) => x !== id)
        : [...config.overlayDimensions, id],
    });
  };

  const toggleCountry = (code: string) => {
    const has = config.countryCodes.includes(code);
    if (has) {
      if (config.countryCodes.length > 1) patch({ countryCodes: config.countryCodes.filter((x) => x !== code) });
    } else {
      if (config.countryCodes.length < 4) patch({ countryCodes: [...config.countryCodes, code] });
    }
  };

  let coverage = 0;
  const primary = config.countryCodes[0];
  if (db && primary) {
    let sum = 0;
    let n = 0;
    for (let y = config.startYear; y <= config.endYear; y++) {
      const sc = db.byCountry[primary]?.[y - 1950];
      if (sc) {
        sum += sc.coverage;
        n++;
      }
    }
    coverage = n ? sum / n : 0;
  }

  return (
    <aside className="control">
      <div className="section">
        <h4>比较模式说明</h4>
        <p className="tiny faint">{MODE_HINTS[config.comparisonMode]}</p>
      </div>

      <div className="section">
        <h4>主图指标</h4>
        <div className="row">
          <button
            className={config.selectedMetric === "composite" ? "active" : ""}
            onClick={() => patch({ selectedMetric: "composite" })}
          >
            {getCompositeShortLabel(datasetMode)}
          </button>
        </div>
        <div className="row">
          {DIMENSIONS.map((d) => (
            <button
              key={d.id}
              className={config.selectedMetric === d.id ? "active" : ""}
              onClick={() => patch({ selectedMetric: d.id })}
              style={config.selectedMetric === d.id ? { borderColor: d.color } : undefined}
            >
              <span className="dot" style={{ background: d.color, marginRight: 4 }} />
              {d.shortName}
            </button>
          ))}
        </div>
      </div>

      <div className="section">
        <h4>叠加维度（对比线）</h4>
        <div className="row">
          {DIMENSIONS.map((d) => (
            <button
              key={d.id}
              className={config.overlayDimensions.includes(d.id) ? "active" : ""}
              onClick={() => toggleOverlay(d.id)}
              style={config.overlayDimensions.includes(d.id) ? { borderColor: d.color } : undefined}
            >
              {d.shortName}
            </button>
          ))}
        </div>
      </div>

      <div className="section">
        <h4>显示开关</h4>
        <div className="row">
          <button className={config.showEvents ? "active" : ""} onClick={() => patch({ showEvents: !config.showEvents })}>
            历史事件
          </button>
          {datasetMode !== "realPilot" && (
            <button className={config.showVolume ? "active" : ""} onClick={() => patch({ showVolume: !config.showVolume })}>
              Volume
            </button>
          )}
          <button className={config.showTrend ? "active" : ""} onClick={() => patch({ showTrend: !config.showTrend })}>
            趋势线
          </button>
          <button className={config.showMA ? "active" : ""} onClick={() => patch({ showMA: !config.showMA })}>
            MA
          </button>
          <button
            className={config.showJointStateTrack ? "active" : ""}
            onClick={() => patch({ showJointStateTrack: !config.showJointStateTrack })}
            aria-pressed={config.showJointStateTrack}
          >
            联合动能状态
          </button>
          <button
            className={config.showJointStateBackground ? "active" : ""}
            onClick={() => patch({ showJointStateBackground: !config.showJointStateBackground })}
            aria-pressed={config.showJointStateBackground}
          >
            状态背景
          </button>
          <button
            className={config.showCapitalFormationTrack ? "active" : ""}
            onClick={() => patch({ showCapitalFormationTrack: !config.showCapitalFormationTrack })}
            aria-pressed={config.showCapitalFormationTrack}
          >
            资本形成
          </button>
          <button
            className={config.showAnalysisSummary ? "active" : ""}
            onClick={() => patch({ showAnalysisSummary: !config.showAnalysisSummary })}
            aria-pressed={config.showAnalysisSummary}
          >
            分析摘要(实验)
          </button>
        </div>
        <details className="control-notes">
          <summary>说明</summary>
          <p className="tiny faint">
            联合动能状态为 Phase 11 展示层（A/B/C/D 类别），仅解释 GDP 与每名就业人员 GDP 的联合动能，不进入正式 K
            线数值、评分或排名；状态轨道与背景为独立开关。
          </p>
          <p className="tiny faint">
            资本形成（固定资本形成占 GDP）为 Phase 14 按需研究轨道，默认关闭、需手动开启；真实 WDI 数据，仅展示
            连续值 + 本国中位数参考 + 轻量 high/low 上下文，不进入正式 K 线数值、评分或排名；高≠更好，低≠不足。
          </p>
          <p className="tiny faint">
            分析摘要（实验）为 Phase 15 轻量摘要面板 + 可展开分析步骤，默认关闭；内容由规则驱动、可复核，
            不生成优劣评分 / 排名 / 预测 / 因果结论 / NDRI。
          </p>
          {datasetMode === "realPilot" && (
            <p className="tiny faint">真实数据 Pilot：Volume（结构变化强度）由模拟事件推导、非真实观测，已隐藏以避免误导。</p>
          )}
        </details>
      </div>

      <div className="section">
        <h4>国家（可多选对比，最多 4）</h4>
        <div className="row">
          {COUNTRIES.filter((c) => datasetMode === "mock" || PHASE7_PILOT_COUNTRIES.includes(c.code)).map((c) => (
            <button
              key={c.code}
              className={config.countryCodes.includes(c.code) ? "active" : ""}
              onClick={() => toggleCountry(c.code)}
            >
              {c.name}
            </button>
          ))}
        </div>
        {datasetMode !== "mock" && (
          <p className="tiny faint">Pilot 模式仅开放 4 个预注册国家（CHN/USA/JPN/IND），不混用模拟国家实体。</p>
        )}
      </div>

      <div className="section">
        <div className="row between">
          <span className="muted tiny">当前主图：{config.selectedMetric === "composite" ? getCompositeScoreLabel(datasetMode) : DIMENSION_MAP[config.selectedMetric]?.name}</span>
          <CoverageBadge coverage={coverage} />
        </div>
        <p className="tiny faint">
          提示：上行 K 线≠全民受益，下行≠全面恶化；综合指数可能掩盖内部结构分化。
        </p>
      </div>

      {datasetMode !== "mock" ? (
        <div className="section">
          <h4>权重</h4>
          <p className="tiny faint">
            Pilot 模式：权重固定为默认、比较模式锁定为「相对本国历史 / 同年四国横截面」之一（与预生成产物一致），编辑已锁定以保证真实与模拟数据隔离，不 hybrid。
          </p>
        </div>
      ) : (
        <WeightEditor />
      )}
    </aside>
  );
}
