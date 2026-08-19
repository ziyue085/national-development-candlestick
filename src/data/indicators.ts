import type { IndicatorDefinition } from "../models/indicator";

/**
 * 指标定义。每个指标属于一个维度（dimension），在维度内按 defaultWeight 相对加权。
 * sim 字段仅用于演示数据生成（由 0-100 维度分反推原始值），接入真实数据后不使用。
 * 方向（direction）严格区分 positive / negative / neutral / nonlinear，避免把规模、速度、质量、风险混为一谈。
 *
 * sim 公式（生成器内使用）：
 *  - positive:    raw = center + sensitivity * (score - 50)
 *  - negative:    raw = center - sensitivity * (score - 50)
 *  - nonlinear:   raw = optimal + sensitivity * (50 - score) / 50   （score 越高越接近 optimal）
 */
export const INDICATORS: IndicatorDefinition[] = [
  // —— 经济与生产 economy ——
  { id: "gdpGrowth", name: "实际GDP增速", dimension: "economy", unit: "%", direction: "positive", normalization: "minMax", defaultWeight: 1.4, description: "反映速度维度。高增速不必然等于高质量。", sourceName: "模拟数据（演示）", sim: { center: 3, sensitivity: 0.12, noise: 1.2, min: -8, max: 14, decimals: 1 } },
  { id: "gdpPerCapita", name: "人均实际GDP", dimension: "economy", unit: "千国际元", direction: "positive", normalization: "minMax", defaultWeight: 1.2, description: "规模与质量维度。", sim: { center: 6, sensitivity: 0.4, noise: 0.5, min: 0.3, max: 70, decimals: 1 } },
  { id: "laborProductivity", name: "劳动生产率指数", dimension: "economy", unit: "指数", direction: "positive", normalization: "minMax", defaultWeight: 1.2, description: "质量维度核心：单位投入的产出。", sim: { center: 50, sensitivity: 1.2, noise: 3, min: 10, max: 180, decimals: 0 } },
  { id: "industryShare", name: "工业增加值占比", dimension: "economy", unit: "%", direction: "nonlinear", normalization: "minMax", defaultWeight: 0.8, description: "非线性：工业化中期上升、后期回落，非单调越好。", optimal: 35, tolerance: 15, sim: { center: 35, sensitivity: 25, noise: 2, min: 12, max: 55, decimals: 1 } },

  // —— 财政与金融 fiscalFinance ——
  { id: "govDebtRatio", name: "政府债务/GDP", dimension: "fiscalFinance", unit: "%", direction: "nonlinear", normalization: "minMax", defaultWeight: 1.2, description: "非线性：过低可能说明财政空间未用，过高带来风险，按阶段评分。", optimal: 40, tolerance: 25, sim: { center: 40, sensitivity: 70, noise: 5, min: 5, max: 250, decimals: 1 } },
  { id: "fiscalDeficit", name: "财政赤字率", dimension: "fiscalFinance", unit: "%", direction: "nonlinear", normalization: "minMax", defaultWeight: 0.9, description: "非线性：适度赤字可促增长，过大损害可持续。", optimal: 0, tolerance: 4, sim: { center: 0, sensitivity: 8, noise: 1, min: -5, max: 15, decimals: 1 } },
  { id: "inflation", name: "通货膨胀率", dimension: "fiscalFinance", unit: "%", direction: "nonlinear", normalization: "minMax", defaultWeight: 1.0, description: "非线性：过低（通缩）与过高均不利，最优约 2%。", optimal: 2, tolerance: 4, sim: { center: 2, sensitivity: 10, noise: 1.5, min: -2, max: 30, decimals: 1 } },
  { id: "bankingStability", name: "银行体系稳定指数", dimension: "fiscalFinance", unit: "0-100", direction: "positive", normalization: "minMax", defaultWeight: 1.1, description: "金融体系稳健性。", sim: { center: 55, sensitivity: 1.0, noise: 4, min: 10, max: 95, decimals: 0 } },

  // —— 人口与人力资本 populationHumanCapital ——
  { id: "fertilityRate", name: "总和生育率", dimension: "populationHumanCapital", unit: "孩/妇女", direction: "nonlinear", normalization: "minMax", defaultWeight: 0.9, description: "非线性：过低（老龄化）与过高（抚养负担）均不利，最优约 2.1。", optimal: 2.1, tolerance: 1.0, sim: { center: 2.1, sensitivity: 2.5, noise: 0.12, min: 1.0, max: 7, decimals: 2 } },
  { id: "lifeExpectancy", name: "预期寿命", dimension: "populationHumanCapital", unit: "岁", direction: "positive", normalization: "minMax", defaultWeight: 1.2, description: "健康人力资本。", sim: { center: 65, sensitivity: 0.5, noise: 1, min: 35, max: 85, decimals: 1 } },
  { id: "eduYears", name: "平均受教育年限", dimension: "populationHumanCapital", unit: "年", direction: "positive", normalization: "minMax", defaultWeight: 1.2, description: "长期人力资本。", sim: { center: 7, sensitivity: 0.18, noise: 0.5, min: 1.5, max: 14, decimals: 1 } },
  { id: "urbanization", name: "城镇化率", dimension: "populationHumanCapital", unit: "%", direction: "nonlinear", normalization: "minMax", defaultWeight: 0.8, description: "非线性：适度城镇化促进集聚，过高或过低均有成本。", optimal: 75, tolerance: 18, sim: { center: 75, sensitivity: 30, noise: 2, min: 10, max: 95, decimals: 1 } },
  { id: "workingAgeShare", name: "劳动年龄人口占比", dimension: "populationHumanCapital", unit: "%", direction: "positive", normalization: "minMax", defaultWeight: 1.0, description: "人口红利代理指标。", sim: { center: 60, sensitivity: 0.2, noise: 1, min: 45, max: 72, decimals: 1 } },

  // —— 科技与创新 technologyInnovation ——
  { id: "rndShare", name: "研发支出/GDP", dimension: "technologyInnovation", unit: "%", direction: "positive", normalization: "minMax", defaultWeight: 1.2, description: "长期潜力投入。", sim: { center: 1.0, sensitivity: 0.05, noise: 0.1, min: 0.1, max: 4.5, decimals: 2 } },
  { id: "patentCount", name: "专利申请指数", dimension: "technologyInnovation", unit: "指数", direction: "positive", normalization: "minMax", defaultWeight: 0.9, description: "创新产出（相对指数）。", sim: { center: 20, sensitivity: 2, noise: 4, min: 1, max: 400, decimals: 0 } },
  { id: "highTechExport", name: "高技术产品出口占比", dimension: "technologyInnovation", unit: "%", direction: "positive", normalization: "minMax", defaultWeight: 1.0, description: "技术自主性在国际分工中的体现。", sim: { center: 15, sensitivity: 0.4, noise: 2, min: 2, max: 50, decimals: 1 } },
  { id: "tfp", name: "全要素生产率指数", dimension: "technologyInnovation", unit: "指数", direction: "positive", normalization: "minMax", defaultWeight: 1.3, description: "质量维度核心：技术进步带来的效率。", sim: { center: 50, sensitivity: 0.8, noise: 3, min: 20, max: 130, decimals: 0 } },

  // —— 社会发展与公平 socialDevelopment ——
  { id: "gini", name: "基尼系数", dimension: "socialDevelopment", unit: "0-1", direction: "nonlinear", normalization: "minMax", defaultWeight: 1.1, description: "非线性：过低可能平均主义，过高损害公平，最优约 0.3。", optimal: 0.3, tolerance: 0.15, sim: { center: 0.3, sensitivity: 0.25, noise: 0.015, min: 0.22, max: 0.65, decimals: 2 } },
  { id: "povertyRate", name: "贫困率", dimension: "socialDevelopment", unit: "%", direction: "negative", normalization: "minMax", defaultWeight: 1.2, description: "越低越好。", sim: { center: 25, sensitivity: 0.5, noise: 3, min: 0, max: 60, decimals: 1 } },
  { id: "healthcareCoverage", name: "医疗覆盖率", dimension: "socialDevelopment", unit: "%", direction: "positive", normalization: "minMax", defaultWeight: 1.0, description: "公共服务可及性。", sim: { center: 50, sensitivity: 0.8, noise: 3, min: 5, max: 100, decimals: 0 } },
  { id: "socialTrust", name: "社会信任指数", dimension: "socialDevelopment", unit: "0-100", direction: "positive", normalization: "minMax", defaultWeight: 0.9, description: "社会资本，影响治理成本。", sim: { center: 45, sensitivity: 0.8, noise: 4, min: 10, max: 90, decimals: 0 } },

  // —— 国家治理与制度能力 governance ——
  { id: "govEffectiveness", name: "政府效能指数", dimension: "governance", unit: "0-100", direction: "positive", normalization: "minMax", defaultWeight: 1.1, description: "政策执行与公共服务供给能力。属价值判断指标，须展示定义与来源偏差。", sim: { center: 50, sensitivity: 1.0, noise: 4, min: 5, max: 98, decimals: 0 } },
  { id: "corruptionControl", name: "腐败控制指数", dimension: "governance", unit: "0-100", direction: "positive", normalization: "minMax", defaultWeight: 1.0, description: "制度质量的代理。不同体系评价口径差异大，仅作参考。", sim: { center: 45, sensitivity: 1.0, noise: 4, min: 5, max: 95, decimals: 0 } },
  { id: "policyStability", name: "政策连续性指数", dimension: "governance", unit: "0-100", direction: "positive", normalization: "minMax", defaultWeight: 1.0, description: "制度适应能力与连续性。", sim: { center: 50, sensitivity: 1.0, noise: 5, min: 5, max: 98, decimals: 0 } },
  { id: "crisisResponse", name: "危机响应能力", dimension: "governance", unit: "0-100", direction: "positive", normalization: "minMax", defaultWeight: 0.9, description: "面对冲击的动员与恢复能力。", sim: { center: 50, sensitivity: 1.0, noise: 4, min: 5, max: 95, decimals: 0 } },

  // —— 外部环境与国家安全 externalSecurity ——
  { id: "warRisk", name: "外部战争风险指数", dimension: "externalSecurity", unit: "0-100", direction: "negative", normalization: "minMax", defaultWeight: 1.2, description: "越高越危险，越低越好。", sim: { center: 30, sensitivity: 0.8, noise: 6, min: 0, max: 95, decimals: 0 } },
  { id: "sanctionIntensity", name: "制裁强度", dimension: "externalSecurity", unit: "0-100", direction: "negative", normalization: "minMax", defaultWeight: 1.1, description: "越高表示受外部封锁越强。", sim: { center: 15, sensitivity: 0.5, noise: 5, min: 0, max: 90, decimals: 0 } },
  { id: "tradeDependency", name: "贸易依存度", dimension: "externalSecurity", unit: "%", direction: "nonlinear", normalization: "minMax", defaultWeight: 0.8, description: "非线性：适度开放有益，过高放大外部冲击。", optimal: 40, tolerance: 25, sim: { center: 40, sensitivity: 30, noise: 3, min: 10, max: 90, decimals: 1 } },
  { id: "sovereigntyRisk", name: "主权信用风险", dimension: "externalSecurity", unit: "0-100", direction: "negative", normalization: "minMax", defaultWeight: 1.0, description: "外部融资脆弱性。", sim: { center: 20, sensitivity: 0.6, noise: 5, min: 0, max: 90, decimals: 0 } },

  // —— 资源、能源与生态 resourcesEnvironment ——
  { id: "energySelfSufficiency", name: "能源自给率", dimension: "resourcesEnvironment", unit: "%", direction: "positive", normalization: "minMax", defaultWeight: 1.1, description: "资源安全。但资源出口依赖过高也含风险。", sim: { center: 55, sensitivity: 0.5, noise: 4, min: 5, max: 100, decimals: 0 } },
  { id: "carbonIntensity", name: "单位GDP碳排放指数", dimension: "resourcesEnvironment", unit: "指数", direction: "negative", normalization: "minMax", defaultWeight: 1.2, description: "越低越好，反映生态效率。", sim: { center: 60, sensitivity: 0.5, noise: 4, min: 10, max: 150, decimals: 0 } },
  { id: "foodSelfSufficiency", name: "粮食自给率", dimension: "resourcesEnvironment", unit: "%", direction: "positive", normalization: "minMax", defaultWeight: 1.0, description: "粮食安全底线。", sim: { center: 90, sensitivity: 0.1, noise: 3, min: 40, max: 100, decimals: 0 } },
  { id: "renewableShare", name: "可再生能源占比", dimension: "resourcesEnvironment", unit: "%", direction: "positive", normalization: "minMax", defaultWeight: 0.9, description: "长期生态可持续性。", sim: { center: 15, sensitivity: 0.5, noise: 2, min: 2, max: 60, decimals: 1 } },
];

export const INDICATOR_MAP: Record<string, IndicatorDefinition> = Object.fromEntries(
  INDICATORS.map((i) => [i.id, i])
);

export const INDICATORS_BY_DIMENSION: Record<string, IndicatorDefinition[]> = INDICATORS.reduce(
  (acc, i) => {
    (acc[i.dimension] ||= []).push(i);
    return acc;
  },
  {} as Record<string, IndicatorDefinition[]>
);
