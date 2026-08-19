import type { CandleTrend, ConfidenceLevel, DevelopmentRegime, VolumeDirection } from "./models/candle";

/** 一级维度定义（综合指数由这 8 个维度加权构成） */
export interface DimensionMeta {
  id: string;
  name: string;
  shortName: string;
  color: string;
  defaultWeight: number;
  description: string;
}

/**
 * 八个一级维度。默认权重来自提示词建议，可被用户自定义覆盖。
 * 注意：权重本身即价值判断，页面会完整展示并允许修改，不声称客观唯一。
 */
export const DIMENSIONS: DimensionMeta[] = [
  {
    id: "economy",
    name: "经济与生产",
    shortName: "经济",
    color: "#4ea1ff",
    defaultWeight: 0.22,
    description: "经济增长、生产率、产业结构与稳定性。区分规模、速度、质量与风险。",
  },
  {
    id: "fiscalFinance",
    name: "财政与金融",
    shortName: "财政金融",
    color: "#36c5b0",
    defaultWeight: 0.13,
    description: "债务、赤字、货币与银行体系稳定。债务非越低越好，按发展阶段非线性评分。",
  },
  {
    id: "populationHumanCapital",
    name: "人口与人力资本",
    shortName: "人口资本",
    color: "#9b8cff",
    defaultWeight: 0.13,
    description: "人口结构、教育、健康与人才流动。区分人口红利、老龄化风险与长期人力资本。",
  },
  {
    id: "technologyInnovation",
    name: "科技与创新",
    shortName: "科技创新",
    color: "#f6c343",
    defaultWeight: 0.14,
    description: "研发投入、专利、高技术产业与全要素生产率。重点衡量长期潜力。",
  },
  {
    id: "socialDevelopment",
    name: "社会发展与公平",
    shortName: "社会公平",
    color: "#ff8f6b",
    defaultWeight: 0.12,
    description: "分配、贫困、医疗教育可及、社会信任。高速增长但差距扩大时表现结构分化。",
  },
  {
    id: "governance",
    name: "国家治理与制度能力",
    shortName: "治理",
    color: "#e15b8c",
    defaultWeight: 0.12,
    description: "政策执行、法治、腐败控制、危机响应。涉及价值判断，须展示定义与来源偏差。",
  },
  {
    id: "externalSecurity",
    name: "外部环境与国家安全",
    shortName: "外部安全",
    color: "#7d8a99",
    defaultWeight: 0.08,
    description: "战争风险、制裁、地缘压力、供应链与主权信用。区分环境恶化与自身脆弱性。",
  },
  {
    id: "resourcesEnvironment",
    name: "资源、能源与生态",
    shortName: "资源生态",
    color: "#6fbf73",
    defaultWeight: 0.06,
    description: "能源与粮食自给、能耗、碳排放。警惕资源诅咒与产业单一风险。",
  },
];

export const DIMENSION_MAP: Record<string, DimensionMeta> = Object.fromEntries(
  DIMENSIONS.map((d) => [d.id, d])
);

export const DEFAULT_WEIGHTS: Record<string, number> = Object.fromEntries(
  DIMENSIONS.map((d) => [d.id, d.defaultWeight])
);

export const DIMENSION_IDS = DIMENSIONS.map((d) => d.id);

/** 趋势元数据 */
export const TREND_META: Record<CandleTrend, { label: string; color: string }> = {
  strongExpansion: { label: "强劲扩张", color: "#2ecc71" },
  expansion: { label: "扩张", color: "#7ed957" },
  sideways: { label: "震荡", color: "#c2a84e" },
  contraction: { label: "收缩", color: "#e08a4b" },
  strongContraction: { label: "严重收缩", color: "#e35d6a" },
  insufficient: { label: "样本不足", color: "#9aa3ad" },
};

/** Volume 方向元数据 */
export const VOLUME_DIRECTION_META: Record<VolumeDirection, { label: string; color: string }> = {
  constructive: { label: "建设性剧变", color: "#4ea1ff" },
  destructive: { label: "破坏性冲击", color: "#e35d6a" },
  mixed: { label: "方向不明高波动", color: "#c2a84e" },
};

/** 置信度元数据 */
export const CONFIDENCE_META: Record<ConfidenceLevel, { label: string; color: string }> = {
  high: { label: "高", color: "#2ecc71" },
  mediumHigh: { label: "中高", color: "#7ed957" },
  medium: { label: "中", color: "#f6c343" },
  mediumLow: { label: "中低", color: "#e08a4b" },
  low: { label: "低", color: "#e35d6a" },
};

/** 阶段元数据（中文标签 + 解释） */
export const REGIME_META: Record<DevelopmentRegime, { label: string; description: string }> = {
  rapidIndustrialization: { label: "快速工业化", description: "经济高速增长、工业份额与城镇化上升、生产率提升。" },
  highGrowth: { label: "高速增长", description: "综合增速高，但结构未必同步优化。" },
  stableDevelopment: { label: "稳态发展", description: "各维度均衡推进，波动较小。" },
  structuralTransformation: { label: "结构转型", description: "产业、制度或社会结构发生显著变化。" },
  overheating: { label: "过热", description: "增速过高伴随通胀、资产泡沫或失衡。" },
  stagflation: { label: "滞胀", description: "增长停滞与通胀并存。" },
  debtDrivenGrowth: { label: "债务驱动增长", description: "增长高度依赖债务与信用扩张，可持续性存疑。" },
  demographicDividend: { label: "人口红利", description: "劳动年龄人口占比高，支撑增长。" },
  demographicPressure: { label: "人口压力", description: "老龄化或人口结构恶化拖累长期潜力。" },
  institutionalCrisis: { label: "制度危机", description: "治理与制度能力显著下滑。" },
  externalShock: { label: "外部冲击", description: "受战争、制裁或全球危机强烈冲击。" },
  recovery: { label: "恢复期", description: "危机或收缩后逐步修复。" },
  longTermStagnation: { label: "长期停滞", description: "增长与结构长期缺乏动力。" },
  stateCapacityExpansion: { label: "国家能力扩张", description: "治理与制度执行能力上升。" },
  stateCapacityDecline: { label: "国家能力衰退", description: "治理与制度执行能力下滑。" },
  unclassified: { label: "未分类", description: "证据不足以可靠归类，仅作参考，不强行下结论。" },
};

/** K 线颜色（考虑色盲友好，不依赖纯红绿） */
export const CANDLE_COLORS = {
  up: "#2ecc71",
  down: "#e35d6a",
  sideways: "#c2a84e",
  // 低置信度使用虚线边框，不靠颜色区分
};
