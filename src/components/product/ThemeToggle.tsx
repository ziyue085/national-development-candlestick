/**
 * ThemeToggle —— 右上角克制的主题切换（暗 / 亮 / 跟随系统）。
 *
 * 单一图标按钮（🌙/☀），点击展开三选项菜单；选择后持久化到 localStorage。
 * 默认“跟随系统”，之后记住用户显式选择。位置克制，不抢主视觉。
 */

import { useEffect, useRef, useState } from "react";
import { useThemeStore, type ThemeMode } from "../../theme";

const OPTIONS: { mode: ThemeMode; label: string; icon: string }[] = [
  { mode: "light", label: "亮色", icon: "☀" },
  { mode: "dark", label: "暗色", icon: "🌙" },
  { mode: "system", label: "跟随系统", icon: "🌗" },
];

export function ThemeToggle() {
  const mode = useThemeStore((s) => s.mode);
  const resolved = useThemeStore((s) => s.resolved);
  const setMode = useThemeStore((s) => s.setMode);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const current = OPTIONS.find((o) => o.mode === mode) ?? OPTIONS[1];
  const icon = resolved === "light" ? "☀" : "🌙";

  return (
    <div className="pv-theme" ref={ref}>
      <button
        className="pv-theme-btn"
        aria-label="切换主题"
        aria-haspopup="menu"
        aria-expanded={open}
        title={`主题：${current.label}`}
        onClick={() => setOpen((v) => !v)}
      >
        <span aria-hidden>{icon}</span>
      </button>
      {open && (
        <div className="pv-theme-menu" role="menu">
          {OPTIONS.map((o) => (
            <button
              key={o.mode}
              role="menuitemradio"
              aria-checked={mode === o.mode}
              className={mode === o.mode ? "active" : ""}
              onClick={() => {
                setMode(o.mode);
                setOpen(false);
              }}
            >
              <span aria-hidden>{o.icon}</span> {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
