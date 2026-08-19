import { useStore } from "../store";
import { DIMENSIONS, DIMENSION_MAP } from "../config";

export function WeightEditor() {
  const config = useStore((s) => s.config);
  const setWeights = useStore((s) => s.setWeights);
  const applyPreset = useStore((s) => s.applyPreset);
  const savePreset = useStore((s) => s.savePreset);
  const presets = useStore((s) => s.presets);

  const onChange = (id: string, val: number) => {
    setWeights({ ...config.weights, [id]: val });
  };

  return (
    <div className="section">
      <h4>权重方案</h4>
      <div className="row">
        <button
          className={config.weightPreset === "default" ? "active" : ""}
          onClick={() => applyPreset("default")}
        >
          默认
        </button>
        <button
          className={config.weightPreset === "equal" ? "active" : ""}
          onClick={() => applyPreset("equal")}
        >
          等权
        </button>
        {Object.keys(presets).map((name) => (
          <button
            key={name}
            className={config.weightPreset === name ? "active" : ""}
            onClick={() => applyPreset(name)}
            title="应用已保存方案"
          >
            {name}
          </button>
        ))}
        <button
          onClick={() => {
            const name = window.prompt("保存当前权重方案为：", "方案A");
            if (name) savePreset(name);
          }}
        >
          保存
        </button>
      </div>

      <div style={{ marginTop: 6 }}>
        {DIMENSIONS.map((d) => {
          const raw = config.weights[d.id] ?? 0;
          const normalized = raw; // store 中已归一化
          return (
            <div className="weight-row" key={d.id}>
              <div className="top">
                <span style={{ color: d.color }}>{d.shortName}</span>
                <span className="muted">{(normalized * 100).toFixed(1)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.4}
                step={0.005}
                value={raw}
                onChange={(e) => onChange(d.id, Number(e.target.value))}
                style={{ accentColor: d.color }}
              />
            </div>
          );
        })}
      </div>
      <p className="tiny faint" style={{ marginTop: 6 }}>
        权重总和为 100%（自动归一化）。权重本身是价值判断，非客观唯一标准。
      </p>
    </div>
  );
}
