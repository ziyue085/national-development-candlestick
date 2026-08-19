/**
 * Phase 17D.8 — 可复现视图状态（URL query ⇄ view state）。
 *
 * 目标：任何一张主线图都能用一段 URL query 精确复现，且
 *  - 非法参数一律 **BLOCKED**，绝不静默回退到默认值（回退=悄悄改变结论）；
 *  - 默认值稳定且显式声明；
 *  - encode 输出键序固定 → 同一状态永远得到同一段 query。
 *
 * 安全边界：严格白名单键，拒绝未知键、重复键、原型污染键、超长 query。
 */

import {
  LAYER_DEFAULT_METRIC,
  LAYER_METRICS,
  MAINLINE_COUNTRIES,
  MAINLINE_LAYERS,
  MAINLINE_METRICS,
  METRIC_TO_LAYER,
} from "../phase17d6/mainlineTypes";
import type { MainlineCountry, MainlineLayer, MainlineMetric } from "../phase17d6/mainlineTypes";

/** 视图种类（Pilot 单国 / 比较实验） */
export const VIEW_KINDS = ["PILOT", "COMPARISON"] as const;
export type ViewKind = (typeof VIEW_KINDS)[number];

/** 数据可用年份边界（与 curated 覆盖一致，冻结） */
export const VIEW_MIN_YEAR = 2000;
export const VIEW_MAX_YEAR = 2023;

/** query 最大长度（防超长输入攻击） */
export const MAX_QUERY_LENGTH = 512;

export interface MainlineViewState {
  view: ViewKind;
  country: MainlineCountry;
  layer: MainlineLayer;
  metric: MainlineMetric;
  startYear: number;
  endYear: number;
}

/** 稳定默认值（冻结；新会话、空 query 一律落到这里） */
export const DEFAULT_VIEW_STATE: Readonly<MainlineViewState> = Object.freeze({
  view: "PILOT",
  country: "CHN",
  layer: "L1_DEVELOPMENT_LEVEL",
  metric: "gdpPerCapita",
  startYear: VIEW_MIN_YEAR,
  endYear: VIEW_MAX_YEAR,
});

/** 允许出现在 query 中的键（白名单，顺序 = encode 输出顺序） */
export const VIEW_STATE_PARAM_KEYS = [
  "view",
  "country",
  "layer",
  "metric",
  "from",
  "to",
] as const;
export type ViewStateParamKey = (typeof VIEW_STATE_PARAM_KEYS)[number];

/** 原型污染相关键（显式拒绝，不依赖 Object.create(null) 的隐式保护） */
export const PROTOTYPE_POLLUTION_KEYS = ["__proto__", "constructor", "prototype"] as const;

export type ViewStateErrorCode =
  | "QUERY_TOO_LONG"
  | "UNKNOWN_PARAM"
  | "DUPLICATE_PARAM"
  | "PROTOTYPE_POLLUTION_ATTEMPT"
  | "INVALID_VIEW"
  | "INVALID_COUNTRY"
  | "INVALID_LAYER"
  | "INVALID_METRIC"
  | "LAYER_METRIC_MISMATCH"
  | "INVALID_YEAR"
  | "YEAR_OUT_OF_RANGE"
  | "INVERTED_RANGE";

export interface ViewStateError {
  code: ViewStateErrorCode;
  detail: string;
}

export type ViewStateParseResult =
  | { status: "OK"; state: MainlineViewState; usedDefaults: ViewStateParamKey[] }
  | { status: "BLOCKED"; errors: ViewStateError[] };

/** 编码为 query 字符串（不含前导 `?`，键序固定） */
export function encodeViewState(state: MainlineViewState): string {
  const pairs: [ViewStateParamKey, string][] = [
    ["view", state.view],
    ["country", state.country],
    ["layer", state.layer],
    ["metric", state.metric],
    ["from", String(state.startYear)],
    ["to", String(state.endYear)],
  ];
  return pairs
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
}

function parseYear(raw: string, field: "from" | "to", errors: ViewStateError[]): number | null {
  if (!/^-?\d+$/.test(raw)) {
    errors.push({ code: "INVALID_YEAR", detail: `${field}=${raw} 不是整数` });
    return null;
  }
  const year = Number(raw);
  if (!Number.isSafeInteger(year)) {
    errors.push({ code: "INVALID_YEAR", detail: `${field}=${raw} 超出安全整数范围` });
    return null;
  }
  if (year < VIEW_MIN_YEAR || year > VIEW_MAX_YEAR) {
    errors.push({
      code: "YEAR_OUT_OF_RANGE",
      detail: `${field}=${year} 超出可用区间 ${VIEW_MIN_YEAR}–${VIEW_MAX_YEAR}`,
    });
    return null;
  }
  return year;
}

/**
 * 解析 query 字符串为视图状态。
 * 允许前导 `?`；空串返回默认状态。任何非法输入返回 BLOCKED 并列出全部问题。
 */
export function decodeViewState(rawQuery: string): ViewStateParseResult {
  const errors: ViewStateError[] = [];

  if (typeof rawQuery !== "string") {
    return { status: "BLOCKED", errors: [{ code: "UNKNOWN_PARAM", detail: "query 非字符串" }] };
  }
  if (rawQuery.length > MAX_QUERY_LENGTH) {
    return {
      status: "BLOCKED",
      errors: [
        { code: "QUERY_TOO_LONG", detail: `长度 ${rawQuery.length} > ${MAX_QUERY_LENGTH}` },
      ],
    };
  }

  const query = rawQuery.startsWith("?") ? rawQuery.slice(1) : rawQuery;
  const seen = new Map<string, string>();

  if (query.trim() !== "") {
    for (const segment of query.split("&")) {
      if (segment === "") continue;
      const eq = segment.indexOf("=");
      const rawKey = eq === -1 ? segment : segment.slice(0, eq);
      const rawValue = eq === -1 ? "" : segment.slice(eq + 1);

      let key: string;
      let value: string;
      try {
        key = decodeURIComponent(rawKey);
        value = decodeURIComponent(rawValue.replace(/\+/g, " "));
      } catch {
        errors.push({ code: "UNKNOWN_PARAM", detail: `无法解码参数片段：${segment.slice(0, 40)}` });
        continue;
      }

      if ((PROTOTYPE_POLLUTION_KEYS as readonly string[]).includes(key)) {
        errors.push({ code: "PROTOTYPE_POLLUTION_ATTEMPT", detail: `拒绝键：${key}` });
        continue;
      }
      if (!(VIEW_STATE_PARAM_KEYS as readonly string[]).includes(key)) {
        errors.push({ code: "UNKNOWN_PARAM", detail: `不在白名单内的参数：${key.slice(0, 40)}` });
        continue;
      }
      if (seen.has(key)) {
        errors.push({ code: "DUPLICATE_PARAM", detail: `参数重复出现：${key}` });
        continue;
      }
      seen.set(key, value);
    }
  }

  const usedDefaults: ViewStateParamKey[] = [];
  const pick = (key: ViewStateParamKey): string | null => {
    if (!seen.has(key)) {
      usedDefaults.push(key);
      return null;
    }
    return seen.get(key) as string;
  };

  const rawView = pick("view");
  const rawCountry = pick("country");
  const rawLayer = pick("layer");
  const rawMetric = pick("metric");
  const rawFrom = pick("from");
  const rawTo = pick("to");

  let view: ViewKind = DEFAULT_VIEW_STATE.view;
  if (rawView !== null) {
    if (!(VIEW_KINDS as readonly string[]).includes(rawView)) {
      errors.push({ code: "INVALID_VIEW", detail: `view=${rawView.slice(0, 40)}` });
    } else {
      view = rawView as ViewKind;
    }
  }

  let country: MainlineCountry = DEFAULT_VIEW_STATE.country;
  if (rawCountry !== null) {
    if (!(MAINLINE_COUNTRIES as readonly string[]).includes(rawCountry)) {
      errors.push({ code: "INVALID_COUNTRY", detail: `country=${rawCountry.slice(0, 40)}` });
    } else {
      country = rawCountry as MainlineCountry;
    }
  }

  let layer: MainlineLayer | null = null;
  if (rawLayer !== null) {
    if (!(MAINLINE_LAYERS as readonly string[]).includes(rawLayer)) {
      errors.push({ code: "INVALID_LAYER", detail: `layer=${rawLayer.slice(0, 40)}` });
    } else {
      layer = rawLayer as MainlineLayer;
    }
  }

  let metric: MainlineMetric | null = null;
  if (rawMetric !== null) {
    if (!(MAINLINE_METRICS as readonly string[]).includes(rawMetric)) {
      errors.push({ code: "INVALID_METRIC", detail: `metric=${rawMetric.slice(0, 40)}` });
    } else {
      metric = rawMetric as MainlineMetric;
    }
  }

  // layer × metric 一致性：两者都给出时必须匹配；只给其一时按冻结映射补齐
  let resolvedLayer: MainlineLayer;
  let resolvedMetric: MainlineMetric;
  if (layer !== null && metric !== null) {
    if (METRIC_TO_LAYER[metric] !== layer || !LAYER_METRICS[layer].includes(metric)) {
      errors.push({
        code: "LAYER_METRIC_MISMATCH",
        detail: `metric=${metric} 属于 ${METRIC_TO_LAYER[metric]}，与 layer=${layer} 不符`,
      });
    }
    resolvedLayer = layer;
    resolvedMetric = metric;
  } else if (metric !== null) {
    resolvedMetric = metric;
    resolvedLayer = METRIC_TO_LAYER[metric];
  } else if (layer !== null) {
    resolvedLayer = layer;
    resolvedMetric = LAYER_DEFAULT_METRIC[layer];
  } else {
    resolvedLayer = DEFAULT_VIEW_STATE.layer;
    resolvedMetric = DEFAULT_VIEW_STATE.metric;
  }

  const startYear = rawFrom === null ? DEFAULT_VIEW_STATE.startYear : parseYear(rawFrom, "from", errors);
  const endYear = rawTo === null ? DEFAULT_VIEW_STATE.endYear : parseYear(rawTo, "to", errors);

  if (startYear !== null && endYear !== null && startYear > endYear) {
    errors.push({ code: "INVERTED_RANGE", detail: `from=${startYear} > to=${endYear}` });
  }

  if (errors.length > 0) {
    return { status: "BLOCKED", errors };
  }

  return {
    status: "OK",
    state: {
      view,
      country,
      layer: resolvedLayer,
      metric: resolvedMetric,
      startYear: startYear as number,
      endYear: endYear as number,
    },
    usedDefaults,
  };
}

/** 状态是否等于冻结默认值（用于判定"是否需要写 URL"） */
export function isDefaultViewState(state: MainlineViewState): boolean {
  return (
    state.view === DEFAULT_VIEW_STATE.view &&
    state.country === DEFAULT_VIEW_STATE.country &&
    state.layer === DEFAULT_VIEW_STATE.layer &&
    state.metric === DEFAULT_VIEW_STATE.metric &&
    state.startYear === DEFAULT_VIEW_STATE.startYear &&
    state.endYear === DEFAULT_VIEW_STATE.endYear
  );
}

/**
 * 切层时的确定性重置：不保留另一层的指标（避免出现无效组合后静默回退）。
 */
export function switchLayer(state: MainlineViewState, nextLayer: MainlineLayer): MainlineViewState {
  const metric = LAYER_METRICS[nextLayer].includes(state.metric)
    ? state.metric
    : LAYER_DEFAULT_METRIC[nextLayer];
  return { ...state, layer: nextLayer, metric };
}
