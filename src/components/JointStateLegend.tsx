import { useState } from "react";
import { useStore } from "../store";
import { JOINT_STATE_META } from "../services/jointStateDisplay";

const ORDER = ["A", "B", "C", "D"] as const;

/**
 * 联合动能状态图例与方法边界说明（Phase 11）。
 * 仅当状态轨道或背景任一开启时显示。提供 A/B/C/D 非颜色编码说明
 * （字母 + 颜色 + 边框样式）与可展开的方法边界（不进入正式数值 / 评分 / 排名）。
 */
export function JointStateLegend() {
  const showTrack = useStore((s) => s.config.showJointStateTrack);
  const showBackground = useStore((s) => s.config.showJointStateBackground);
  const [open, setOpen] = useState(false);

  if (!showTrack && !showBackground) return null;

  return (
    <div className="joint-legend" aria-label="联合动能状态图例">
      <div className="joint-legend-row">
        <span className="muted tiny">
          联合动能状态（展示/解释层，不进入正式 K 线数值、评分或排名）：
        </span>
        {ORDER.map((k) => {
          const m = JOINT_STATE_META[k];
          return (
            <span key={k} className="joint-chip" title={m.explanation}>
              <span
                className="joint-swatch"
                style={{
                  background: m.color,
                  borderStyle: m.borderStyle,
                  borderWidth: 1,
                  borderColor: m.color,
                }}
              >
                {k}
              </span>
              <span className="tiny">{m.nameZh}</span>
            </span>
          );
        })}
        <button className="link tiny" onClick={() => setOpen((o) => !o)}>
          {open ? "收起方法边界" : "方法边界说明"}
        </button>
      </div>
      {open && (
        <div className="joint-note tiny faint">
          <ul>
            <li>
              联合状态（A/B/C/D）是描述性分类，由 GDP 增长率与每名就业人员 GDP 增长率共同决定，不进入正式 K
              线 Open/High/Low/Close，不参与评分或国家排名。
            </li>
            <li>
              每名就业人员 GDP 不是每小时劳动生产率；D 表示双重收缩但非“最差排名”，C 非“优于”B。
            </li>
            <li>
              B 与 C 是两种不同结构（方向背离），并非 +1 与 -1 的简单对称优劣关系；状态代码不用于求平均、累计或回归。
            </li>
            <li>
              5 年 / 10 年视图仅做非算术聚合（状态构成、主导状态、含 D 标记），主导状态仅表示出现最多的类别。
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}
