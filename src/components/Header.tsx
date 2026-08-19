import { useRef, useState } from "react";
import { useStore } from "../store";
import type { DatasetMode } from "../store";
import { COUNTRIES } from "../data/countries";
import { PHASE7_PILOT_COUNTRIES } from "../data/real";
import { CANDLE_PERIODS, COMPARISON_MODES, PILOT_COMPARISON_MODES } from "./labels";
import { CoverageBadge } from "./DataQualityBadge";
import { downloadFile, exportConfigJSON, parseConfigJSON } from "../services/exportService";
import { getYearScore } from "../services/scoringService";
import { clamp } from "../utils/math";

export function Header() {
  const config = useStore((s) => s.config);
  const patch = useStore((s) => s.patch);
  const db = useStore((s) => s.db);
  const resetConfig = useStore((s) => s.resetConfig);
  const importConfig = useStore((s) => s.importConfig);
  const datasetMode = useStore((s) => s.datasetMode);
  const setDatasetMode = useStore((s) => s.setDatasetMode);
  const fileRef = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const primary = config.countryCodes[0];
  let coverage = 0;
  if (db && primary) {
    let sum = 0;
    let n = 0;
    for (let y = config.startYear; y <= config.endYear; y++) {
      const sc = getYearScore(db, primary, y);
      if (sc) {
        sum += sc.coverage;
        n++;
      }
    }
    coverage = n ? sum / n : 0;
  }

  const isPilot = datasetMode !== "mock";
  const available = COUNTRIES.filter(
    (c) => !config.countryCodes.includes(c.code) && (!isPilot || PHASE7_PILOT_COUNTRIES.includes(c.code))
  );

  const onImport = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseConfigJSON(String(reader.result));
      if (parsed) importConfig(parsed);
      else alert("配置文件解析失败");
    };
    reader.readAsText(file);
  };

  return (
    <header className="header">
      <div className="brand">
        <span className="title">国家发展 K 线图</span>
        <span className="sub">National Development Candlestick · 演示数据</span>
      </div>

      <div className="group">
        <span className="label">国家</span>
        {config.countryCodes.map((code) => {
          const c = COUNTRIES.find((x) => x.code === code);
          return (
            <span className="country-chip" key={code}>
              {c?.name ?? code}
              {config.countryCodes.length > 1 && (
                <span
                  className="x"
                  onClick={() => patch({ countryCodes: config.countryCodes.filter((x) => x !== code) })}
                >
                  ×
                </span>
              )}
            </span>
          );
        })}
        {available.length > 0 && (
          <select
            value=""
            onChange={(e) => {
              if (e.target.value)
                patch({ countryCodes: [...config.countryCodes, e.target.value].slice(0, 4) });
            }}
          >
            <option value="">+ 添加</option>
            {available.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="group">
        <span className="label">时间</span>
        <input
          type="number"
          value={config.startYear}
          min={isPilot ? 2000 : 1950}
          max={isPilot ? 2023 : 2025}
          onChange={(e) =>
            patch({
              startYear: clamp(
                Number(e.target.value),
                isPilot ? 2000 : 1950,
                config.endYear
              ),
            })
          }
        />
        <span className="muted">–</span>
        <input
          type="number"
          value={config.endYear}
          min={isPilot ? 2000 : 1950}
          max={isPilot ? 2023 : 2025}
          onChange={(e) =>
            patch({ endYear: clamp(Number(e.target.value), config.startYear, isPilot ? 2023 : 2025) })
          }
        />
        {!isPilot && (
          <>
            <button className="ghost" onClick={() => patch({ startYear: 2005, endYear: 2025 })}>
              20年
            </button>
            <button className="ghost" onClick={() => patch({ startYear: 1975, endYear: 2025 })}>
              50年
            </button>
            <button className="ghost" onClick={() => patch({ startYear: 1950, endYear: 2025 })}>
              全部
            </button>
          </>
        )}
      </div>

      <div className="group">
        <span className="label">周期</span>
        <div className="seg">
          {CANDLE_PERIODS.map((p) => (
            <button
              key={p}
              className={config.candlePeriod === p ? "active" : ""}
              onClick={() => patch({ candlePeriod: p })}
            >
              {p}年
            </button>
          ))}
        </div>
      </div>

      <div className="group">
        <span className="label">比较</span>
        {isPilot ? (
          <select
            value={config.comparisonMode}
            onChange={(e) => patch({ comparisonMode: e.target.value as typeof config.comparisonMode })}
            title="Pilot 模式仅允许两种标准化：相对本国历史 / 同年四国横截面"
          >
            {PILOT_COMPARISON_MODES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        ) : (
          <select
            value={config.comparisonMode}
            onChange={(e) => patch({ comparisonMode: e.target.value as typeof config.comparisonMode })}
          >
            {COMPARISON_MODES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="group">
        <span className="label">数据集</span>
        <div className="seg">
          <button
            className={datasetMode === "mock" ? "active" : ""}
            onClick={() => setDatasetMode("mock" as DatasetMode)}
            title="确定性模拟数据"
          >
            模拟数据
          </button>
          <button
            className={datasetMode === "fixturePilot" ? "active" : ""}
            onClick={() => setDatasetMode("fixturePilot" as DatasetMode)}
            title="离线 Fixture（合成 WDI 样本，非权威，仅验证链路）"
          >
            离线 Fixture
          </button>
          <button
            className={datasetMode === "realPilot" ? "active" : ""}
            onClick={() => setDatasetMode("realPilot" as DatasetMode)}
            title="真实数据 Pilot（World Bank 官方接口实际抓取，仅四国六指标）"
          >
            真实数据 Pilot
          </button>
        </div>
      </div>

      <div className="group">
        <CoverageBadge coverage={coverage} />
      </div>

      <div className="group menu" style={{ marginLeft: "auto" }}>
        <button onClick={() => setMenuOpen((v) => !v)}>设置 ▾</button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImport(f);
            e.target.value = "";
          }}
        />
        {menuOpen && (
          <div className="pop">
            <button
              onClick={() => {
                downloadFile("ndc-config.json", exportConfigJSON(config));
                setMenuOpen(false);
              }}
            >
              导出配置 JSON
            </button>
            <button
              onClick={() => {
                fileRef.current?.click();
                setMenuOpen(false);
              }}
            >
              导入配置 JSON
            </button>
            <button
              onClick={() => {
                resetConfig();
                setMenuOpen(false);
              }}
            >
              重置全部设置
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
