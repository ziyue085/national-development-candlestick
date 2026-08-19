import type { CandlePeriod, ComparisonMode } from "../models/analysis";

export const CANDLE_PERIODS: CandlePeriod[] = [1, 5, 10];

export const COMPARISON_MODES: { value: ComparisonMode; label: string }[] = [
  { value: "historicalSelf", label: "相对本国历史" },
  { value: "globalPeers", label: "同年全球同位" },
  { value: "regionalPeers", label: "同区域" },
  { value: "developmentPeers", label: "同发展阶段" },
];

/** Pilot（fixture / real）仅允许的两种比较模式（禁用 globalPeers / regional / development），与 store PILOT_COMPARISON_MODES 对齐 */
export const PILOT_COMPARISON_MODES: { value: ComparisonMode; label: string }[] = [
  { value: "historicalSelf", label: "相对本国历史" },
  { value: "pilotCrossSection", label: "同年四国横截面" },
];

/** 各比较模式在 UI 中的持续说明 */
export const MODE_HINTS: Record<ComparisonMode, string> = {
  historicalSelf:
    "相对自身历史：展示该国在自身参考历史区间（2000–2023 固定）中的相对位置。分数不随可视时间范围变化；0 分=本国参考区间相对低位，不代表绝对发展水平为零；不同国家的分数不可直接比较。",
  pilotCrossSection:
    "同年四国横截面：展示该国在同年四个试点国家（CHN/USA/JPN/IND）样本中的相对位置。样本仅 4 国、且大量维度缺指标，不构成全球排名或政策评价；样本不足（<3 国）时自动回退并标明。",
  globalPeers:
    "全球同年比较：展示该国在同一年度全部可用国家样本中的相对位置（同年横截面百分位）。当前仅 7 个演示国家，不代表全球真实排名。",
  regionalPeers:
    "区域同年比较：仅与同区域国家比较。样本不足（如某区域仅 1 国）时自动回退到全球同年，并在详情中标明。",
  developmentPeers:
    "同发展阶段比较：仅与同发展阶段分组比较。当前分组为演示分类（高收入 / 中高收入 / 中低收入），不能视为正式国家分组；样本不足时回退到全球同年。",
};

export const DIMENSION_LABELS: Record<string, string> = {
  economy: "经济与生产",
  fiscalFinance: "财政与金融",
  populationHumanCapital: "人口与人力资本",
  technologyInnovation: "科技与创新",
  socialDevelopment: "社会发展与公平",
  governance: "国家治理与制度",
  externalSecurity: "外部环境与安全",
  resourcesEnvironment: "资源、能源与生态",
};
