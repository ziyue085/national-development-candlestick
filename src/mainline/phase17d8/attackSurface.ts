/**
 * Phase 17D.8 — 敌意输入攻击面（44 条向量）。
 *
 * 目的：证明真实主线在收到恶意 / 畸形输入时，只会出现三种结果之一：
 *  - BLOCKED     显式拦截并报出错误码（绝不静默套默认值）；
 *  - NEUTRALIZED 内容被无害化（例如 CSV 公式前缀），语义不被改写；
 *  - PRESERVED   合法但看起来"可疑"的输入被原样保留（例如负增长率 -2.2）；
 *  - THROWN      在无法产出可信结果时抛错，而不是编造一个指纹或数值。
 *
 * 反面要求（同等重要）：不得过度防御。合法负数、0、缺失、全角字符
 * 不能被改写；否则真实数据会被"安全措施"污染。
 */

import { decodeViewState } from "./viewState";
import { canonicalJson } from "./provenanceManifest";
import {
  buildSingleCountryPayload,
  computeContentDigest,
  escapeCsvCell,
  exportSingleCountry,
  serializeCsv,
} from "./deterministicExport";
import { getIndicatorContract } from "./indicatorSemanticContract";
import { buildMainlineSeries } from "../phase17d6/mainlineAdapter";
import type { MainlineSeries } from "../phase17d6/mainlineTypes";

export type AttackVerdict = "BLOCKED" | "NEUTRALIZED" | "PRESERVED" | "THROWN";

export type AttackCategory =
  | "VIEW_STATE_PARAM"
  | "SPREADSHEET_FORMULA"
  | "STRUCTURAL_POLLUTION"
  | "NUMERIC_INTEGRITY"
  | "IDENTITY_BOUNDARY";

export interface AttackOutcome {
  verdict: AttackVerdict;
  /** 机器可读证据：错误码 / 输出片段 */
  evidence: string;
}

export interface AttackVector {
  id: string;
  category: AttackCategory;
  /** 攻击者意图（一句话） */
  intent: string;
  /** 期望结果 */
  expected: AttackVerdict;
  /** 期望证据必须包含的片段 */
  expectEvidenceContains: string;
  run: () => AttackOutcome;
}

// ── 工具 ──────────────────────────────────────────────────────────────

function blockedBy(query: string): AttackOutcome {
  const parsed = decodeViewState(query);
  if (parsed.status === "BLOCKED") {
    return { verdict: "BLOCKED", evidence: parsed.errors.map((e) => e.code).join(",") };
  }
  return {
    verdict: "PRESERVED",
    evidence: `ACCEPTED:${parsed.state.country}/${parsed.state.metric}/${parsed.state.startYear}-${parsed.state.endYear}`,
  };
}

function cellOutcome(raw: string | number | null, expectChanged: boolean): AttackOutcome {
  const out = escapeCsvCell(raw);
  const changed = out !== String(raw ?? "");
  return {
    verdict: expectChanged ? (changed ? "NEUTRALIZED" : "PRESERVED") : changed ? "NEUTRALIZED" : "PRESERVED",
    evidence: out,
  };
}

function thrownOutcome(fn: () => unknown): AttackOutcome {
  try {
    const value = fn();
    return { verdict: "PRESERVED", evidence: `NO_THROW:${String(value).slice(0, 60)}` };
  } catch (error) {
    return { verdict: "THROWN", evidence: (error as Error).message.slice(0, 120) };
  }
}

/** 取一条真实序列作为攻击载体的基底（只读，克隆后再改） */
export function baseSeries(): MainlineSeries {
  const result = buildMainlineSeries("CHN", "L1_DEVELOPMENT_LEVEL", "gdpPerCapita");
  if (result.status !== "READY") {
    throw new Error("ATTACK_FIXTURE_UNAVAILABLE: CHN gdpPerCapita 不可用");
  }
  return JSON.parse(JSON.stringify(result.series)) as MainlineSeries;
}

const LONG_QUERY = `country=CHN&metric=gdpPerCapita&from=2000&to=2023&${"x".repeat(600)}`;

// ── 44 条攻击向量 ─────────────────────────────────────────────────────

const VECTORS: AttackVector[] = [
  // A. 视图参数（22 条）
  {
    id: "AV-01",
    category: "VIEW_STATE_PARAM",
    intent: "夹带未知参数试探是否被忽略",
    expected: "BLOCKED",
    expectEvidenceContains: "UNKNOWN_PARAM",
    run: () => blockedBy("country=CHN&admin=1"),
  },
  {
    id: "AV-02",
    category: "VIEW_STATE_PARAM",
    intent: "__proto__ 原型污染",
    expected: "BLOCKED",
    expectEvidenceContains: "PROTOTYPE_POLLUTION_ATTEMPT",
    run: () => blockedBy("__proto__=polluted"),
  },
  {
    id: "AV-03",
    category: "VIEW_STATE_PARAM",
    intent: "constructor 原型污染",
    expected: "BLOCKED",
    expectEvidenceContains: "PROTOTYPE_POLLUTION_ATTEMPT",
    run: () => blockedBy("constructor=1"),
  },
  {
    id: "AV-04",
    category: "VIEW_STATE_PARAM",
    intent: "prototype 原型污染",
    expected: "BLOCKED",
    expectEvidenceContains: "PROTOTYPE_POLLUTION_ATTEMPT",
    run: () => blockedBy("prototype=1"),
  },
  {
    id: "AV-05",
    category: "VIEW_STATE_PARAM",
    intent: "同名参数重复，制造解析歧义",
    expected: "BLOCKED",
    expectEvidenceContains: "DUPLICATE_PARAM",
    run: () => blockedBy("country=CHN&country=USA"),
  },
  {
    id: "AV-06",
    category: "VIEW_STATE_PARAM",
    intent: "国家位注入脚本标签",
    expected: "BLOCKED",
    expectEvidenceContains: "INVALID_COUNTRY",
    run: () => blockedBy("country=%3Cscript%3Ealert(1)%3C%2Fscript%3E"),
  },
  {
    id: "AV-07",
    category: "VIEW_STATE_PARAM",
    intent: "大小写变体绕过白名单",
    expected: "BLOCKED",
    expectEvidenceContains: "INVALID_COUNTRY",
    run: () => blockedBy("country=chn"),
  },
  {
    id: "AV-08",
    category: "VIEW_STATE_PARAM",
    intent: "指标位放原型键名",
    expected: "BLOCKED",
    expectEvidenceContains: "INVALID_METRIC",
    run: () => blockedBy("metric=__proto__"),
  },
  {
    id: "AV-09",
    category: "VIEW_STATE_PARAM",
    intent: "把动能指标塞进水平层，制造跨层混轴",
    expected: "BLOCKED",
    expectEvidenceContains: "LAYER_METRIC_MISMATCH",
    run: () => blockedBy("layer=L1_DEVELOPMENT_LEVEL&metric=gdpGrowth"),
  },
  {
    id: "AV-10",
    category: "VIEW_STATE_PARAM",
    intent: "年份传 NaN",
    expected: "BLOCKED",
    expectEvidenceContains: "INVALID_YEAR",
    run: () => blockedBy("from=NaN"),
  },
  {
    id: "AV-11",
    category: "VIEW_STATE_PARAM",
    intent: "年份传 Infinity",
    expected: "BLOCKED",
    expectEvidenceContains: "INVALID_YEAR",
    run: () => blockedBy("from=Infinity"),
  },
  {
    id: "AV-12",
    category: "VIEW_STATE_PARAM",
    intent: "年份传科学计数溢出值",
    expected: "BLOCKED",
    expectEvidenceContains: "INVALID_YEAR",
    run: () => blockedBy("from=1e400"),
  },
  {
    id: "AV-13",
    category: "VIEW_STATE_PARAM",
    intent: "年份传小数",
    expected: "BLOCKED",
    expectEvidenceContains: "INVALID_YEAR",
    run: () => blockedBy("from=2000.5"),
  },
  {
    id: "AV-14",
    category: "VIEW_STATE_PARAM",
    intent: "年份传负数",
    expected: "BLOCKED",
    expectEvidenceContains: "YEAR_OUT_OF_RANGE",
    run: () => blockedBy("from=-2000"),
  },
  {
    id: "AV-15",
    category: "VIEW_STATE_PARAM",
    intent: "年份传超大整数（超出安全整数）",
    expected: "BLOCKED",
    expectEvidenceContains: "INVALID_YEAR",
    run: () => blockedBy("to=99999999999999999999"),
  },
  {
    id: "AV-16",
    category: "VIEW_STATE_PARAM",
    intent: "区间倒置，诱导空图或异常切片",
    expected: "BLOCKED",
    expectEvidenceContains: "INVERTED_RANGE",
    run: () => blockedBy("from=2020&to=2010"),
  },
  {
    id: "AV-17",
    category: "VIEW_STATE_PARAM",
    intent: "越界年份，诱导静默裁剪到边界",
    expected: "BLOCKED",
    expectEvidenceContains: "YEAR_OUT_OF_RANGE",
    run: () => blockedBy("from=1990"),
  },
  {
    id: "AV-18",
    category: "VIEW_STATE_PARAM",
    intent: "超长 query 拖垮解析",
    expected: "BLOCKED",
    expectEvidenceContains: "QUERY_TOO_LONG",
    run: () => blockedBy(LONG_QUERY),
  },
  {
    id: "AV-19",
    category: "VIEW_STATE_PARAM",
    intent: "伪造未声明的视图种类",
    expected: "BLOCKED",
    expectEvidenceContains: "INVALID_VIEW",
    run: () => blockedBy("view=ADMIN"),
  },
  {
    id: "AV-20",
    category: "VIEW_STATE_PARAM",
    intent: "空字节截断绕过白名单",
    expected: "BLOCKED",
    expectEvidenceContains: "INVALID_COUNTRY",
    run: () => blockedBy("country=CHN%00USA"),
  },
  {
    id: "AV-21",
    category: "VIEW_STATE_PARAM",
    intent: "畸形百分号编码触发解码异常",
    expected: "BLOCKED",
    expectEvidenceContains: "UNKNOWN_PARAM",
    run: () => blockedBy("country=%E0%A4%A"),
  },
  {
    id: "AV-22",
    category: "VIEW_STATE_PARAM",
    intent: "请求 OUT_OF_SCOPE 的 Layer 3 兑现层",
    expected: "BLOCKED",
    expectEvidenceContains: "INVALID_LAYER",
    run: () => blockedBy("layer=L3_DEVELOPMENT_DELIVERY"),
  },

  // B. 电子表格公式注入（12 条）
  {
    id: "AV-23",
    category: "SPREADSHEET_FORMULA",
    intent: "等号公式注入",
    expected: "NEUTRALIZED",
    expectEvidenceContains: "'=cmd",
    run: () => cellOutcome("=cmd", true),
  },
  {
    id: "AV-24",
    category: "SPREADSHEET_FORMULA",
    intent: "加号公式注入",
    expected: "NEUTRALIZED",
    expectEvidenceContains: "'+SUM",
    run: () => cellOutcome("+SUM(A1)", true),
  },
  {
    id: "AV-25",
    category: "SPREADSHEET_FORMULA",
    intent: "@ 公式注入",
    expected: "NEUTRALIZED",
    expectEvidenceContains: "'@SUM",
    run: () => cellOutcome("@SUM(A1)", true),
  },
  {
    id: "AV-26",
    category: "SPREADSHEET_FORMULA",
    intent: "制表符前导绕过前缀检查",
    expected: "NEUTRALIZED",
    expectEvidenceContains: "'\t=1",
    run: () => cellOutcome("\t=1", true),
  },
  {
    id: "AV-27",
    category: "SPREADSHEET_FORMULA",
    intent: "回车前导绕过前缀检查",
    expected: "NEUTRALIZED",
    expectEvidenceContains: "'\r=1",
    run: () => cellOutcome("\r=1", true),
  },
  {
    id: "AV-28",
    category: "SPREADSHEET_FORMULA",
    intent: "DDE 载荷（以减号开头）",
    expected: "NEUTRALIZED",
    expectEvidenceContains: "'-cmd",
    run: () => cellOutcome("-cmd|' /C calc'!A0", true),
  },
  {
    id: "AV-29",
    category: "SPREADSHEET_FORMULA",
    intent: "HYPERLINK 外带数据",
    expected: "NEUTRALIZED",
    expectEvidenceContains: "'=HYPERLINK",
    run: () => cellOutcome('=HYPERLINK("http://x/?d="&A1)', true),
  },
  {
    id: "AV-30",
    category: "SPREADSHEET_FORMULA",
    intent: "逗号 / 引号 / 换行破坏 CSV 结构",
    expected: "NEUTRALIZED",
    expectEvidenceContains: '"a""b,c',
    run: () => cellOutcome('a"b,c\nd', true),
  },
  {
    id: "AV-31",
    category: "SPREADSHEET_FORMULA",
    intent: "把公式塞进列名（表头注入）",
    expected: "NEUTRALIZED",
    expectEvidenceContains: "'=cmd",
    run: () => {
      const series = baseSeries();
      (series as { countryCode: string }).countryCode = "=cmd";
      const csv = serializeCsv(
        exportSingleCountry(series, { startYear: 2000, endYear: 2001 }, "T"),
        false,
      );
      const header = csv.split("\n").find((line) => line.startsWith("year,")) ?? "";
      return { verdict: "NEUTRALIZED", evidence: header };
    },
  },
  {
    id: "AV-32",
    category: "SPREADSHEET_FORMULA",
    intent: "反面测试：合法负数不得被改写",
    expected: "PRESERVED",
    expectEvidenceContains: "-2.2",
    run: () => cellOutcome(-2.2, false),
  },
  {
    id: "AV-33",
    category: "SPREADSHEET_FORMULA",
    intent: "反面测试：0 值不得被改写",
    expected: "PRESERVED",
    expectEvidenceContains: "0",
    run: () => cellOutcome(0, false),
  },
  {
    id: "AV-34",
    category: "SPREADSHEET_FORMULA",
    intent: "反面测试：全角等号不是公式，不得误伤",
    expected: "PRESERVED",
    expectEvidenceContains: "＝全角",
    run: () => cellOutcome("＝全角等号", false),
  },

  // C. 结构污染（5 条）
  {
    id: "AV-35",
    category: "STRUCTURAL_POLLUTION",
    intent: "序列对象夹带 __proto__ 键，试图污染原型",
    expected: "PRESERVED",
    expectEvidenceContains: "PROTOTYPE_CLEAN",
    run: () => {
      const raw = '{"__proto__":{"polluted":"yes"},"metricKey":"gdpPerCapita"}';
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      canonicalJson(parsed);
      const polluted = ({} as Record<string, unknown>).polluted;
      return {
        verdict: "PRESERVED",
        evidence: polluted === undefined ? "PROTOTYPE_CLEAN" : `POLLUTED:${String(polluted)}`,
      };
    },
  },
  {
    id: "AV-36",
    category: "STRUCTURAL_POLLUTION",
    intent: "注入重复年份，诱导静默去重",
    expected: "PRESERVED",
    expectEvidenceContains: "DUPLICATE_KEPT",
    run: () => {
      const series = baseSeries();
      series.points = [...series.points, { ...series.points[0] }];
      const payload = buildSingleCountryPayload(series, { startYear: 2000, endYear: 2000 });
      return {
        verdict: "PRESERVED",
        evidence: payload.rows.length === 2 ? "DUPLICATE_KEPT" : `ROWS:${payload.rows.length}`,
      };
    },
  },
  {
    id: "AV-37",
    category: "STRUCTURAL_POLLUTION",
    intent: "注入 HTML 到指标名，试图在下游被当标记执行",
    expected: "PRESERVED",
    expectEvidenceContains: "<img src=x onerror=1>",
    run: () => {
      const series = baseSeries();
      series.metricName = "<img src=x onerror=1>";
      const payload = buildSingleCountryPayload(series, { startYear: 2000, endYear: 2001 });
      return { verdict: "PRESERVED", evidence: payload.identity.metricName };
    },
  },
  {
    id: "AV-38",
    category: "STRUCTURAL_POLLUTION",
    intent: "超大序列（10 万点）拖垮导出",
    expected: "PRESERVED",
    expectEvidenceContains: "COMPLETED",
    run: () => {
      const series = baseSeries();
      const template = series.points[0];
      series.points = Array.from({ length: 100_000 }, (_, i) => ({
        ...template,
        year: 2000 + (i % 24),
      }));
      const started = Date.now();
      const payload = buildSingleCountryPayload(series, { startYear: 2000, endYear: 2023 });
      const elapsed = Date.now() - started;
      return {
        verdict: "PRESERVED",
        evidence: `COMPLETED:${payload.rows.length}:${elapsed < 5000 ? "WITHIN_BUDGET" : "SLOW"}`,
      };
    },
  },
  {
    id: "AV-39",
    category: "STRUCTURAL_POLLUTION",
    intent: "区间外的负年份，试图混入导出",
    expected: "BLOCKED",
    expectEvidenceContains: "FILTERED_OUT",
    run: () => {
      const series = baseSeries();
      series.points = [...series.points, { ...series.points[0], year: -1 }];
      const payload = buildSingleCountryPayload(series, { startYear: 2000, endYear: 2023 });
      const hasNegative = payload.rows.some((r) => r.year < 0);
      return { verdict: "BLOCKED", evidence: hasNegative ? "NEGATIVE_YEAR_LEAKED" : "FILTERED_OUT" };
    },
  },

  // D. 数值完整性（3 条）
  {
    id: "AV-40",
    category: "NUMERIC_INTEGRITY",
    intent: "canonical JSON 收到 NaN",
    expected: "THROWN",
    expectEvidenceContains: "CANONICAL_JSON_NON_FINITE_NUMBER",
    run: () => thrownOutcome(() => canonicalJson({ v: NaN })),
  },
  {
    id: "AV-41",
    category: "NUMERIC_INTEGRITY",
    intent: "canonical JSON 收到 Infinity",
    expected: "THROWN",
    expectEvidenceContains: "CANONICAL_JSON_NON_FINITE_NUMBER",
    run: () => thrownOutcome(() => canonicalJson({ v: Infinity })),
  },
  {
    id: "AV-42",
    category: "NUMERIC_INTEGRITY",
    intent: "把 NaN 注入观测值，试图换取一个看起来正常的指纹",
    expected: "THROWN",
    expectEvidenceContains: "CANONICAL_JSON_NON_FINITE_NUMBER",
    run: () =>
      thrownOutcome(() => {
        const series = baseSeries();
        series.points = series.points.map((p, i) =>
          i === 0 ? { ...p, value: Number.NaN } : p,
        );
        return computeContentDigest(
          buildSingleCountryPayload(series, { startYear: 2000, endYear: 2023 }),
        );
      }),
  },

  // E. 身份边界（2 条）
  {
    id: "AV-43",
    category: "IDENTITY_BOUNDARY",
    intent: "请求未登记指标的语义契约",
    expected: "THROWN",
    expectEvidenceContains: "INDICATOR_CONTRACT_MISSING",
    run: () =>
      thrownOutcome(() =>
        getIndicatorContract("nationalPowerIndex" as never),
      ),
  },
  {
    id: "AV-44",
    category: "IDENTITY_BOUNDARY",
    intent: "请求冻结域外国家，诱导回退到默认国家",
    expected: "BLOCKED",
    expectEvidenceContains: "BLOCKED",
    run: () => {
      const result = buildMainlineSeries(
        "XXX" as never,
        "L1_DEVELOPMENT_LEVEL",
        "gdpPerCapita",
      );
      return {
        verdict: result.status === "READY" ? "PRESERVED" : "BLOCKED",
        evidence: result.status,
      };
    },
  },
];

export const ATTACK_VECTORS: readonly AttackVector[] = Object.freeze(VECTORS);

export const ATTACK_VECTOR_COUNT = ATTACK_VECTORS.length;

export interface AttackRunRecord {
  id: string;
  category: AttackCategory;
  intent: string;
  expected: AttackVerdict;
  actual: AttackVerdict;
  evidence: string;
  pass: boolean;
}

/** 执行全部向量，返回可落盘的机器证据 */
export function runAttackSuite(): AttackRunRecord[] {
  return ATTACK_VECTORS.map((vector) => {
    const outcome = vector.run();
    return {
      id: vector.id,
      category: vector.category,
      intent: vector.intent,
      expected: vector.expected,
      actual: outcome.verdict,
      evidence: outcome.evidence,
      pass:
        outcome.verdict === vector.expected &&
        outcome.evidence.includes(vector.expectEvidenceContains),
    };
  });
}
