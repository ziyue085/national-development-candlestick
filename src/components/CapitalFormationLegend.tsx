import { useState } from "react";
import { useStore } from "../store";

/**
 * 资本形成研究轨道图例与方法边界说明（Phase 14）。
 * 仅当资本形成轨道开启时显示，提供永久边界（结构性比例、非回报率/效率、
 * 高≠更好、低≠不足、不进入正式数值），与联合状态图例隔离、互不耦合。
 * §七：mock（模拟 K 线）模式下，真实 WDI 轨道隐藏，并显示清晰提示，
 * 避免真实数据与模拟 K 线无提示并置、误导用户。
 */
export function CapitalFormationLegend() {
  const showTrack = useStore((s) => s.config.showCapitalFormationTrack);
  const datasetMode = useStore((s) => s.datasetMode);
  const [open, setOpen] = useState(false);

  if (!showTrack) return null;

  // §七：mock 模式下轨道隐藏，仅给出清晰提示，不渲染真实 WDI 图例。
  if (datasetMode === "mock") {
    return (
      <div className="capital-legend capital-legend-mock" aria-label="资本形成研究轨道（模拟模式已隐藏）">
        <span className="muted tiny">
          资本形成研究轨道（真实 WDI 数据）在当前<b>模拟模式</b>下已隐藏：真实 WDI 数据不与模拟 K 线并置，以免混淆。
        </span>
        <span className="faint tiny">
          切换到「真实 Pilot」模式即可开启本轨道（默认关闭、需手动开启）。
        </span>
      </div>
    );
  }

  return (
    <div className="capital-legend" aria-label="资本形成研究轨道图例">
      <div className="capital-legend-row">
        <span className="muted tiny">
          固定资本形成占 GDP（展示/研究层，真实 WDI 数据，不进入正式 K 线数值、评分或排名）：
        </span>
        <span className="capital-swatch" title="连续值折线（1年=年度值；5/10年=窗口均值）" />
        <span className="tiny">连续值</span>
        <span className="capital-swatch band" title="窗口最小—最大范围带" />
        <span className="tiny">区间带</span>
        <span className="capital-swatch median" title="本国历史中位数参考线" />
        <span className="tiny">中位数</span>
        <button className="link tiny" onClick={() => setOpen((o) => !o)}>
          {open ? "收起方法边界" : "方法边界说明"}
        </button>
      </div>
      {open && (
        <div className="capital-note tiny faint">
          <ul>
            <li>
              固定资本形成占 GDP 是<strong>结构性比例</strong>，不是资本回报率、也不是投资效率；高占比≠高质量增长，低占比≠投资不足。
            </li>
            <li>
              本轨道仅作「按需研究」展示：连续值 + 本国历史中位数参考 + 轻量 high/low 上下文，默认关闭、需手动开启。
            </li>
            <li>不绘制资本形成 OHLC 蜡烛；不编码 I1–I4 为第二状态轨道；不进入正式 Close / Open / High / Low / 评分 / 排名。</li>
            <li>相关性≠因果；占比相同不代表经济结构相同；不同国家价格、制度与统计口径存在差异。</li>
          </ul>
        </div>
      )}
    </div>
  );
}
