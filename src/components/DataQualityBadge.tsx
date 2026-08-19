import type { ConfidenceLevel } from "../models/candle";
import { CONFIDENCE_META } from "../config";

export function ConfidenceBadge({ level }: { level: ConfidenceLevel }) {
  const m = CONFIDENCE_META[level];
  return (
    <span className="badge" title={`置信度：${m.label}`}>
      <span className="dot" style={{ background: m.color }} />
      {m.label}置信
    </span>
  );
}

export function CoverageBadge({ coverage }: { coverage: number }) {
  const pct = Math.round(coverage * 100);
  const color = pct >= 85 ? "var(--up)" : pct >= 65 ? "var(--warn)" : "var(--down)";
  return (
    <span className="badge" title="窗口内有效指标占比（数据完整度）">
      <span className="dot" style={{ background: color }} />
      数据完整度 {pct}%
    </span>
  );
}
