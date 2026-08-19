import type { AnalysisConfig } from "../models/analysis";

/** 触发浏览器下载文本/JSON 文件 */
export function downloadFile(filename: string, content: string, mime = "application/json"): void {
  try {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch {
    /* 忽略下载失败 */
  }
}

/** 导出当前分析配置为 JSON 字符串 */
export function exportConfigJSON(config: AnalysisConfig): string {
  const payload = {
    schema: "ndc.config.v1",
    exportedAt: new Date().toISOString(),
    note: "国家发展 K 线图 · 演示配置导出（数据为模拟数据）",
    config,
  };
  return JSON.stringify(payload, null, 2);
}

/** 解析导入的配置 JSON，返回 AnalysisConfig 片段（容错） */
export function parseConfigJSON(text: string): Partial<AnalysisConfig> | null {
  try {
    const obj = JSON.parse(text);
    const cfg = obj?.config ?? obj;
    if (!cfg || typeof cfg !== "object") return null;
    return cfg as Partial<AnalysisConfig>;
  } catch {
    return null;
  }
}
