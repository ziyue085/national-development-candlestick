/**
 * 产品层 UI 状态（Frontend Product Preview V1）。
 *
 * 与旧 store（composite / ScoreDB / mock）完全独立：产品层只读真实数据，
 * 不触及任何研究权威、不计算综合分、不存在“模拟默认”。
 * Overview / Compare 永远是真实数据；Research Lab 才挂载旧 dashboard（可含 Simulation）。
 */

import { create } from "zustand";
import {
  ALLOWED_PRODUCT_COUNTRY_CODES,
  DATA_MAX_YEAR,
  DATA_MIN_YEAR,
  MAX_COMPARE_COUNTRIES,
  PRODUCT_INDICATOR_MAP,
} from "../../data/product/realProductData";

export type ProductView = "overview" | "compare" | "research";
export type YearPreset = "all" | "20y" | "10y";

export interface YearRange {
  start: number;
  end: number;
}

export interface ProductDrawerState {
  open: boolean;
  indicatorId: string;
  countryCode: string;
}

interface ProductState {
  view: ProductView;

  // Overview
  primaryCountry: string;
  metric: string;
  yearRange: YearRange;
  showEvents: boolean;

  // Compare
  compareCountries: string[];
  compareMetric: string;
  compareYearRange: YearRange;
  compareShowEvents: boolean;

  // Provenance drawer
  drawer: ProductDrawerState;

  // Responsive
  mobileNavOpen: boolean;

  setView: (v: ProductView) => void;
  setPrimaryCountry: (code: string) => void;
  setMetric: (id: string) => void;
  setYearRange: (r: YearRange) => void;
  applyYearPreset: (p: YearPreset) => void;
  toggleEvents: () => void;

  toggleCompareCountry: (code: string) => void;
  setCompareMetric: (id: string) => void;
  setCompareYearRange: (r: YearRange) => void;
  applyCompareYearPreset: (p: YearPreset) => void;
  toggleCompareEvents: () => void;

  openDrawer: (indicatorId: string, countryCode: string) => void;
  closeDrawer: () => void;

  setMobileNav: (open: boolean) => void;
}

function presetToRange(p: YearPreset): YearRange {
  if (p === "20y") return { start: DATA_MAX_YEAR - 19, end: DATA_MAX_YEAR };
  if (p === "10y") return { start: DATA_MAX_YEAR - 9, end: DATA_MAX_YEAR };
  return { start: DATA_MIN_YEAR, end: DATA_MAX_YEAR };
}

function clampYear(y: number): number {
  return Math.min(DATA_MAX_YEAR, Math.max(DATA_MIN_YEAR, Math.round(y)));
}

export const useProductStore = create<ProductState>((set, get) => ({
  view: "overview",

  primaryCountry: "CHN",
  metric: "gdpPerCapita",
  yearRange: { start: DATA_MIN_YEAR, end: DATA_MAX_YEAR },
  showEvents: true,

  compareCountries: ["CHN", "USA"],
  compareMetric: "gdpPerCapita",
  compareYearRange: { start: DATA_MIN_YEAR, end: DATA_MAX_YEAR },
  compareShowEvents: true,

  drawer: { open: false, indicatorId: "gdpPerCapita", countryCode: "CHN" },

  mobileNavOpen: false,

  setView: (v) => set({ view: v, mobileNavOpen: false }),

  setPrimaryCountry: (code) => {
    if (!ALLOWED_PRODUCT_COUNTRY_CODES.includes(code)) return;
    set({ primaryCountry: code });
  },
  setMetric: (id) => {
    if (!PRODUCT_INDICATOR_MAP[id]) return;
    set({ metric: id });
  },
  setYearRange: (r) =>
    set({ yearRange: { start: clampYear(r.start), end: clampYear(r.end) } }),
  applyYearPreset: (p) => set({ yearRange: presetToRange(p) }),
  toggleEvents: () => set({ showEvents: !get().showEvents }),

  toggleCompareCountry: (code) => {
    if (!ALLOWED_PRODUCT_COUNTRY_CODES.includes(code)) return;
    const cur = get().compareCountries;
    if (cur.includes(code)) {
      if (cur.length > 1) set({ compareCountries: cur.filter((c) => c !== code) });
    } else {
      if (cur.length < MAX_COMPARE_COUNTRIES)
        set({ compareCountries: [...cur, code].slice(0, MAX_COMPARE_COUNTRIES) });
    }
  },
  setCompareMetric: (id) => {
    if (!PRODUCT_INDICATOR_MAP[id]) return;
    set({ compareMetric: id });
  },
  setCompareYearRange: (r) =>
    set({ compareYearRange: { start: clampYear(r.start), end: clampYear(r.end) } }),
  applyCompareYearPreset: (p) => set({ compareYearRange: presetToRange(p) }),
  toggleCompareEvents: () => set({ compareShowEvents: !get().compareShowEvents }),

  openDrawer: (indicatorId, countryCode) =>
    set({ drawer: { open: true, indicatorId, countryCode } }),
  closeDrawer: () =>
    set({ drawer: { open: false, indicatorId: get().drawer.indicatorId, countryCode: get().drawer.countryCode } }),

  setMobileNav: (open) => set({ mobileNavOpen: open }),
}));
