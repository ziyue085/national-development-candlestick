import type { DimensionContribution } from "../models/candle";
import { DIMENSION_MAP } from "../config";

/** 贡献分解：双向条形（正向右绿、负向左红），可解释 Open→Close 的变化来源 */
export function ContributionChart({ contributions }: { contributions: DimensionContribution[] }) {
  const max = Math.max(0.5, ...contributions.map((c) => Math.abs(c.contribution)));
  return (
    <div>
      {contributions.map((c) => {
        const name = DIMENSION_MAP[c.dimension]?.shortName ?? c.dimension;
        const pct = (Math.abs(c.contribution) / max) * 50;
        const color = c.direction === "positive" ? "var(--up)" : c.direction === "negative" ? "var(--down)" : "var(--text-faint)";
        return (
          <div className="contribution-item" key={c.dimension}>
            <span style={{ width: 64, flex: "0 0 64px" }}>{name}</span>
            <div className="bar" style={{ position: "relative" }}>
              <span
                style={{
                  position: "absolute",
                  left: c.contribution >= 0 ? "50%" : `${50 - pct}%`,
                  width: `${pct}%`,
                  background: color,
                }}
              />
            </div>
            <span style={{ width: 52, textAlign: "right", color }}>{c.contribution.toFixed(1)}</span>
          </div>
        );
      })}
    </div>
  );
}
