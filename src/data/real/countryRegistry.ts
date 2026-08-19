import type { CountryRegistryEntry } from "./types";

/**
 * Phase 7 国家实体注册表（registry-v1，冻结于 2026-07-11）。
 *
 * 核心规则（§九）：
 * - 国家聚合项（世界合计、收入组、区域）不得误当作国家；
 * - 苏联(SUN)与俄罗斯(RUS)不得静默拼接；
 * - 东德(DDR)与西德(FRG)不得无规则合并；
 * - 德国统一前(1990及以前)数据须明确处理方法；
 * - 领土变化可能造成时序不可比；
 * - 国家名称变化不等于统计实体连续。
 *
 * 真实数据层一律以 ISO3 为主键；UI 展示用的内部短码(CN/US/...)在 UI 层映射，不在此表。
 */

export const COUNTRY_REGISTRY: CountryRegistryEntry[] = [
  {
    internalCode: "CHN",
    iso3: "CHN",
    worldBankCode: "CHN",
    unM49: "156",
    nameZh: "中国",
    nameEn: "China",
    region: "Asia",
    developmentGroup: "Upper middle income",
    validFrom: "1949",
    notes: ["1949 年后为中华人民共和国；计划经济转市场经济存在 SNA 口径断点(约1993)，须登记 SeriesBreak。"],
  },
  {
    internalCode: "USA",
    iso3: "USA",
    worldBankCode: "USA",
    unM49: "840",
    nameZh: "美国",
    nameEn: "United States",
    region: "North America",
    developmentGroup: "High income",
    validFrom: "1776",
    notes: ["统计实体连续；主要风险为口径修订与基准年变化。"],
  },
  {
    internalCode: "JPN",
    iso3: "JPN",
    worldBankCode: "JPN",
    unM49: "392",
    nameZh: "日本",
    nameEn: "Japan",
    region: "Asia",
    developmentGroup: "High income",
    validFrom: "1947",
    notes: ["统计实体连续。"],
  },
  {
    internalCode: "IND",
    iso3: "IND",
    worldBankCode: "IND",
    unM49: "356",
    nameZh: "印度",
    nameEn: "India",
    region: "South Asia",
    developmentGroup: "Lower middle income",
    validFrom: "1947",
    notes: ["1947 年独立；部分早期序列覆盖不全。"],
  },

  // —— 历史实体（首批 pilot 不纳入，但须登记规则以备后续）——
  {
    internalCode: "DEU",
    iso3: "DEU",
    worldBankCode: "DEU",
    unM49: "276",
    nameZh: "德国（统一后）",
    nameEn: "Germany",
    validFrom: "1991",
    predecessorCodes: ["FRG", "DDR"],
    notes: [
      "1991 年起为统一德国(DEU)。",
      "1990 及以前西德为 FRG、东德为 DDR，分列；不得无规则合并。",
      "纳入时时间从 1991 年起更稳妥；统一本身须登记 SeriesBreak(countryBoundaryChange)。",
    ],
  },
  {
    internalCode: "FRG",
    iso3: "DEU",
    worldBankCode: "DEU",
    nameZh: "西德",
    nameEn: "Germany (FRG, West)",
    validFrom: "1949",
    validTo: "1990",
    successorCodes: ["DEU"],
    notes: ["西德(联邦德国)，1990 前；与东德分开。"],
  },
  {
    internalCode: "DDR",
    iso3: "DEU",
    worldBankCode: "DEU",
    nameZh: "东德",
    nameEn: "Germany (DDR, East)",
    validFrom: "1949",
    validTo: "1990",
    successorCodes: ["DEU"],
    notes: ["东德(民主德国)，1990 前；与西德分开，不得合并。"],
  },
  {
    internalCode: "RUS",
    iso3: "RUS",
    worldBankCode: "RUS",
    unM49: "643",
    nameZh: "俄罗斯联邦",
    nameEn: "Russian Federation",
    validFrom: "1992",
    predecessorCodes: ["SUN"],
    notes: [
      "1992 年起为俄罗斯联邦(RUS)。",
      "苏联(SUN)与 RUS 不得静默拼接；如纳入，时间从 1992 年起，并登记 SeriesBreak(countryBoundaryChange)。",
    ],
  },
  {
    internalCode: "SUN",
    iso3: "SUN",
    nameZh: "苏联",
    nameEn: "USSR (Soviet Union)",
    validFrom: "1922",
    validTo: "1991",
    successorCodes: ["RUS", "UKR", "KAZ", "BLR", "OTH"],
    notes: [
      "1922–1991；计划经济体核算(SM)与 SNA 口径差异大。",
      "与 RUS 不连续，禁止拼接为单一时序。",
      "首批 pilot 不纳入（边界与口径变化过大）。",
    ],
  },

  // —— 聚合项黑名单（不得误当作国家）——
  {
    internalCode: "WLD",
    iso3: undefined,
    worldBankCode: "WLD",
    nameZh: "世界合计",
    nameEn: "World",
    notes: ["聚合项，不是国家；禁止进入国家级 K 线。"],
  },
  {
    internalCode: "OECD",
    nameZh: "OECD 收入组",
    nameEn: "OECD",
    notes: ["收入/组织聚合项，不是国家；禁止进入国家级 K 线。"],
  },
  {
    internalCode: "HIC",
    nameZh: "高收入组",
    nameEn: "High income",
    notes: ["世界银行收入组聚合项，不是国家；仅用于 developmentPeers 分组参考，不单独评分。"],
  },
  {
    internalCode: "MIC",
    nameZh: "中高收入组",
    nameEn: "Upper middle income",
    notes: ["世界银行收入组聚合项，不是国家；仅用于 developmentPeers 分组参考。"],
  },
  {
    internalCode: "LMC",
    nameZh: "中低收入组",
    nameEn: "Lower middle income",
    notes: ["世界银行收入组聚合项，不是国家；仅用于 developmentPeers 分组参考。"],
  },
];

/** 仅国家实体（排除聚合项），供 pilot / 评分使用 */
export const REAL_COUNTRIES: CountryRegistryEntry[] = COUNTRY_REGISTRY.filter(
  (c) => !["WLD", "OECD", "HIC", "MIC", "LMC"].includes(c.internalCode)
);

/** pilot 首批国家 */
export const PHASE7_PILOT_COUNTRIES = ["CHN", "USA", "JPN", "IND"];

export const COUNTRY_REGISTRY_MAP: Record<string, CountryRegistryEntry> =
  Object.fromEntries(COUNTRY_REGISTRY.map((c) => [c.internalCode, c]));

/** Country Registry 集合版本（canonical semver，Phase 8.10.6 冻结）。
 *  legacy: "registry-v1" */
export const COUNTRY_REGISTRY_VERSION = "1.0.0";
