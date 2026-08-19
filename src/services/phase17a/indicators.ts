/**
 * Phase 17A — 指标与国家规范（§十二/§十三）。
 *
 * 仅使用这 6 个 WDI 指标（4 宏观 + 2 生活结果），不新增其他指标。
 * 其中 4 个已在 Phase 8 指标注册表为 approved（phase8RegistryMatch=true），
 * 另 2 个（NY.GDP.PCAP.PP.KD、NY.GDP.PCAP.KD.ZG）在 Phase 8 注册表中不存在，
 * 在此局部定义，引用 canonical WDI 系列码 + WDI 提供的 unit/definition，
 * 不回写冻结的 Phase 8 注册表（phase8RegistryMatch=false）。
 */

import type { Phase17aIndicatorSpec, Phase17aCountrySpec } from "./phase17aTypes";

/** Phase 17A 四国（与 Phase 8 pilot 国家一致） */
export const PHASE17A_COUNTRIES: Phase17aCountrySpec[] = [
  { countryCode: "CHN", nameZh: "中国", nameEn: "China" },
  { countryCode: "USA", nameZh: "美国", nameEn: "United States" },
  { countryCode: "JPN", nameZh: "日本", nameEn: "Japan" },
  { countryCode: "IND", nameZh: "印度", nameEn: "India" },
];

export const PHASE17A_INDICATORS: Phase17aIndicatorSpec[] = [
  {
    indicatorCode: "NY.GDP.PCAP.KD",
    group: "macro",
    phase8RegistryId: "gdpPerCapita",
    phase8RegistryMatch: true,
    displayNameZh: "人均实际GDP（2015年不变价美元）",
    displayNameEn: "GDP per capita (constant 2015 US$)",
    unit: "constant 2015 US$",
    direction: "positive",
    definition:
      "GDP per capita based on constant local currency converted to constant 2015 US$. Market-price basis (NOT PPP).",
    crossCountryComparability: "conditionallyComparable",
    methodologyWarnings: ["marketPriceNotPpp", "priceBaseYear2015", "nationalAccountsRevision"],
  },
  {
    indicatorCode: "NY.GDP.PCAP.PP.KD",
    group: "macro",
    phase8RegistryMatch: false,
    displayNameZh: "人均GDP（PPP，2017年不变价国际元）",
    displayNameEn: "GDP per capita, PPP (constant 2017 international $)",
    unit: "constant 2017 international $",
    direction: "positive",
    definition:
      "GDP per capita converted to international dollars using PPP rates, constant 2017 international $. NOT directly comparable to market-price NY.GDP.PCAP.KD.",
    crossCountryComparability: "conditionallyComparable",
    methodologyWarnings: ["pppBasisNotMarketPrice", "pppBaseYear2017", "pppRateRevision"],
  },
  {
    indicatorCode: "NY.GDP.MKTP.KD.ZG",
    group: "macro",
    phase8RegistryId: "gdpGrowth",
    phase8RegistryMatch: true,
    displayNameZh: "实际GDP增长率（年化%）",
    displayNameEn: "GDP growth (annual %)",
    unit: "%",
    direction: "positive",
    definition:
      "Annual percentage growth rate of GDP at market prices based on constant local currency. Aggregate (not per capita).",
    crossCountryComparability: "conditionallyComparable",
    methodologyWarnings: ["aggregateNotPerCapita", "baseYearRevision", "pandemicBaseEffect2020"],
  },
  {
    indicatorCode: "NY.GDP.PCAP.KD.ZG",
    group: "macro",
    phase8RegistryMatch: false,
    displayNameZh: "人均GDP增长率（年化%）",
    displayNameEn: "GDP per capita growth (annual %)",
    unit: "%",
    direction: "positive",
    definition:
      "Annual percentage growth rate of GDP per capita based on constant local currency. Derived from population-adjusted GDP; revisions common.",
    crossCountryComparability: "conditionallyComparable",
    methodologyWarnings: ["perCapitaGrowthDerived", "baseYearRevision", "pandemicBaseEffect2020"],
  },
  {
    indicatorCode: "SP.DYN.LE00.IN",
    group: "outcome",
    phase8RegistryId: "lifeExpectancy",
    phase8RegistryMatch: true,
    displayNameZh: "出生预期寿命（年）",
    displayNameEn: "Life expectancy at birth (years)",
    unit: "years",
    direction: "positive",
    definition:
      "Life expectancy at birth, total (years). Standard demographic definition, internationally comparable for descriptive purposes.",
    crossCountryComparability: "conditionallyComparable",
    methodologyWarnings: ["pandemicShortTermVolatility2020", "registrationQualityVaries", "historicalBackcastVaries"],
  },
  {
    indicatorCode: "SP.DYN.IMRT.IN",
    group: "outcome",
    phase8RegistryId: "infantMortality",
    phase8RegistryMatch: true,
    displayNameZh: "婴儿死亡率（每千活产死亡）",
    displayNameEn: "Mortality rate, infant (per 1,000 live births)",
    unit: "per 1,000 live births",
    direction: "negative",
    definition:
      "Infant mortality rate (deaths under age 1 per 1,000 live births). Stable definition, comparable for descriptive purposes but not assumed fully homogeneous.",
    crossCountryComparability: "conditionallyComparable",
    methodologyWarnings: ["registrationQualityVaries", "historicalBackcastVaries"],
  },
];

export const MACRO_INDICATORS = PHASE17A_INDICATORS.filter((i) => i.group === "macro").map((i) => i.indicatorCode);
export const OUTCOME_INDICATORS = PHASE17A_INDICATORS.filter((i) => i.group === "outcome").map((i) => i.indicatorCode);
