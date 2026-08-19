/**
 * 产品层（Frontend Product Preview V1）只读数据类型。
 *
 * 这些类型只描述“产品 UI 需要消费的投影结构”，不修改任何研究权威数据。
 * 数值一律来自 src/data/real/realDataset.json（realPilot，World Bank WDI 真实抓取），
 * 本层仅做投影（读取 + 结构化），不重算、不补零、不插值、不 forward/backward fill。
 */

export type ProductObservationStatus =
  | "observed"
  | "officialEstimate"
  | "officialUnspecified"
  | "modeledEstimate"
  | "provisional"
  | "forecast"
  | "interpolated"
  | "imputed"
  | "missing";

/** 单点观测。value === null 表示“该年无观测”，主图应断开，绝不补 0。 */
export interface ProductSeriesPoint {
  year: number;
  value: number | null;
  status: ProductObservationStatus;
  sourceId: string;
  vintage: string;
  qualityFlags: string[];
}

export type ProductMetricGroup = "economy" | "health" | "population";

export type ProductValueFormat = "currency" | "percent" | "number";

export interface ProductIndicator {
  id: string;
  nameZh: string;
  nameEn: string;
  shortZh: string;
  unit: string;
  group: ProductMetricGroup;
  direction: "positive" | "negative" | "neutral" | "nonlinear";
  format: ProductValueFormat;
  description: string;
  sourceId: string;
  sourceName: string;
  seriesCode: string;
}

export interface ProductCountry {
  code: string;
  nameZh: string;
  nameEn: string;
}

export interface ProductBreak {
  year: number;
  type: string;
  description: string;
}

export interface ProductProvenance {
  indicatorId: string;
  countryCode: string;
  indicatorNameZh: string;
  indicatorNameEn: string;
  sourceId: string;
  sourceName: string;
  organization: string;
  seriesCode: string;
  vintage: string;
  license: string;
  url: string | null;
  snapshotHash: string | null;
  requestUrl: string | null;
  observationStatus: ProductObservationStatus;
  retrievedAt: string | null;
  breaks: ProductBreak[];
  note: string;
}

export interface ProductLatest {
  value: number | null;
  year: number | null;
  status: ProductObservationStatus;
}

export interface ProductChange {
  fromYear: number;
  fromValue: number;
  toYear: number;
  toValue: number;
  absChange: number;
  relChange: number | null;
}
