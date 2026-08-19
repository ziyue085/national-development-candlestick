import type { Country } from "../models/country";

/**
 * 演示用国家列表（7 个）。startYear/endYear 固定 1950–2025，便于统一聚合。
 * note 明确声明这是模拟数据，不代表真实历史评价。
 */
export const COUNTRIES: Country[] = [
  {
    code: "CN",
    name: "中国",
    region: "东亚",
    developmentGroup: "中高收入",
    startYear: 1950,
    endYear: 2025,
    note: "演示数据：模拟一个从低收入农业国到工业强国的长周期轨迹。",
  },
  {
    code: "US",
    name: "美国",
    region: "北美",
    developmentGroup: "高收入",
    startYear: 1950,
    endYear: 2025,
    note: "演示数据：模拟成熟发达经济体的长周期波动。",
  },
  {
    code: "JP",
    name: "日本",
    region: "东亚",
    developmentGroup: "高收入",
    startYear: 1950,
    endYear: 2025,
    note: "演示数据：模拟高速赶超后长期停滞的轨迹。",
  },
  {
    code: "DE",
    name: "德国",
    region: "西欧",
    developmentGroup: "高收入",
    startYear: 1950,
    endYear: 2025,
    note: "演示数据：模拟工业强国与统一后的再平衡。",
  },
  {
    code: "GB",
    name: "英国",
    region: "西欧",
    developmentGroup: "高收入",
    startYear: 1950,
    endYear: 2025,
    note: "演示数据：模拟去工业化与金融化路径。",
  },
  {
    code: "RU",
    name: "苏联/俄罗斯",
    region: "欧亚",
    developmentGroup: "中高收入",
    startYear: 1950,
    endYear: 2025,
    note: "演示数据：模拟超级大国解体与转型冲击。",
  },
  {
    code: "IN",
    name: "印度",
    region: "南亚",
    developmentGroup: "中低收入",
    startYear: 1950,
    endYear: 2025,
    note: "演示数据：模拟后发大国的渐进工业化与人口红利。",
  },
];

export const COUNTRY_MAP: Record<string, Country> = Object.fromEntries(
  COUNTRIES.map((c) => [c.code, c])
);
