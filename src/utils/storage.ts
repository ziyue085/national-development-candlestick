import type { AnalysisConfig } from "../models/analysis";

const KEY = "ndc.config.v1";

export function loadConfig(): Partial<AnalysisConfig> | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<AnalysisConfig>;
  } catch {
    return null;
  }
}

export function saveConfig(cfg: AnalysisConfig): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(cfg));
  } catch {
    /* 隐私模式或配额限制时静默失败 */
  }
}

export function clearConfig(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
