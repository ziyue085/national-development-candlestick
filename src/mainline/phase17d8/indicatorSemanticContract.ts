/**
 * Phase 17D.8 — 指标语义契约（Indicator Semantic Contract）。
 *
 * 目的：把 17D.6/17D.7 中散落在注释、文案与审计里的"这个指标到底意味着什么、
 * 允许怎么说、禁止怎么说"固化为**可测试的机器契约**，供 UI 文案、导出脚注、
 * 静态语言审计与 RC 冻结门禁共同消费。
 *
 * 硬边界（与既有阶段一致，不放宽）：
 *  - 只读 curated 真实数据，不评分、不 composite、不排名、不 NDRI、不作因果解释；
 *  - 反向指标保留原值，不反转、不打分、不用颜色表达优劣；
 *  - 缺失保 gap，负值 / 0 原样保留；
 *  - 单指标单轴，不混轴、不做跨指标合成。
 *
 * 本文件是**声明式契约**，不含任何数据计算逻辑。
 */

import type { MainlineLayer, MainlineMetric, Directionality } from "../phase17d6/mainlineTypes";
import { MAINLINE_METRICS, METRIC_TO_LAYER, METRIC_DIRECTIONALITY } from "../phase17d6/mainlineTypes";

/**
 * 指标角色：说明该指标在解释框架中"是什么类型的量"。
 * 不是评级，也不构成层级高低。
 */
export type IndicatorRole =
  | "ECONOMIC_LEVEL"
  | "HEALTH_OUTCOME"
  | "DEMOGRAPHIC_STATE"
  | "STRUCTURAL_COMPOSITION"
  | "ECONOMIC_MOMENTUM";

export const INDICATOR_ROLE_NAMES_ZH: Readonly<Record<IndicatorRole, string>> = {
  ECONOMIC_LEVEL: "经济水平量（level）",
  HEALTH_OUTCOME: "健康结果量（outcome）",
  DEMOGRAPHIC_STATE: "人口状态量（state）",
  STRUCTURAL_COMPOSITION: "结构构成量（composition）",
  ECONOMIC_MOMENTUM: "经济动能量（momentum）",
};

/** 图表类型（冻结：Layer 1 线，Layer 2 零轴柱；禁止 OHLC / 金融蜡烛语义） */
export type ContractChartType = "LINE_LEVEL_SINGLE_AXIS" | "BAR_SIGNED_ZERO_BASELINE";

/** 比较资格：是否允许进入跨国描述比较实验 */
export type ComparisonEligibility =
  | "ELIGIBLE_DESCRIPTIVE_ONLY"
  | "ELIGIBLE_WITH_STRUCTURAL_CAVEAT"
  | "NOT_ELIGIBLE";

export interface IndicatorSemanticContract {
  /** 指标键（与 MAINLINE_METRICS 一致） */
  metricKey: MainlineMetric;
  /** 所属 Layer（与 METRIC_TO_LAYER 一致，冗余声明用于交叉校验） */
  layer: MainlineLayer;
  /** 指标角色 */
  indicatorRole: IndicatorRole;
  /** 方向性（与 METRIC_DIRECTIONALITY 一致，冗余声明用于交叉校验） */
  directionality: Directionality;
  /**
   * 是否允许在文案中使用"规范性方向"（即 高=好 / 低=好 之类的价值判断）。
   * false 表示任何优劣暗示都构成违规。
   */
  normativeDirectionAllowed: boolean;
  /** 数值到底代表什么（事实陈述） */
  valueMeaning: string;
  /** 允许的表述方式（白名单式示例，非穷举） */
  allowedLanguage: readonly string[];
  /** 禁止的表述方式（黑名单，静态审计据此判违规） */
  forbiddenLanguage: readonly string[];
  /** 是否允许进入跨国比较实验 */
  comparisonEligible: ComparisonEligibility;
  /** 图表类型 */
  chartType: ContractChartType;
  /** 值为 0 时的含义 */
  zeroMeaning: string;
  /** 值为负时的含义 */
  negativeMeaning: string;
  /** 值缺失时的含义 */
  missingMeaning: string;
  /** 展示该指标时必须同时呈现的警示（UI 与导出均需带） */
  mandatoryWarnings: readonly string[];
}

/** 所有指标共用的强制警示（每个指标的 mandatoryWarnings 都包含它们） */
export const UNIVERSAL_MANDATORY_WARNINGS = [
  "本视图为单一官方指标的描述性呈现，不是国家发展综合评价。",
  "不排名、不评分、不合成指数；数值差异不构成国家优劣判断。",
  "不提供因果解释：曲线形态不能推断政策效果或制度质量。",
] as const;

/** 跨国比较场景追加的强制警示 */
export const COMPARISON_MANDATORY_WARNINGS = [
  "跨国比较仅为同口径同来源的描述性并列，不构成排名或优劣评价。",
  "各国统计口径、覆盖年份与修订历史可能存在差异，请结合来源脚注解读。",
] as const;

/**
 * 六个指标的正式语义契约（冻结）。
 * 修改任何一条都视为契约变更，必须同步更新 docs/phase17d8 与测试。
 */
export const INDICATOR_SEMANTIC_CONTRACTS: Readonly<
  Record<MainlineMetric, IndicatorSemanticContract>
> = {
  gdpPerCapita: {
    metricKey: "gdpPerCapita",
    layer: "L1_DEVELOPMENT_LEVEL",
    indicatorRole: "ECONOMIC_LEVEL",
    directionality: "HIGHER_COMMONLY_READ_AS_HIGHER_LEVEL",
    normativeDirectionAllowed: false,
    valueMeaning:
      "按不变价（constant 2015 US$）计算的人均国内生产总值，是一国总产出除以总人口的宏观经济水平量。",
    allowedLanguage: [
      "人均 GDP（不变价）在该年份为 X 美元。",
      "该序列在观测区间内呈上升 / 下降 / 波动形态。",
      "该指标常被用作经济产出水平的粗略量度。",
    ],
    forbiddenLanguage: [
      "等同于居民收入或家庭可支配收入",
      "等同于生活水平或生活质量",
      "等同于社会福利水平",
      "等同于综合发展水平或国家实力",
      "据此判断国家领先 / 落后",
    ],
    comparisonEligible: "ELIGIBLE_DESCRIPTIVE_ONLY",
    chartType: "LINE_LEVEL_SINGLE_AXIS",
    zeroMeaning: "理论下界，实际数据中不出现；若出现应视为数据异常并保留原值上报。",
    negativeMeaning: "该指标不应为负；若出现负值视为数据异常，原样保留并标注，不做裁剪。",
    missingMeaning: "该年份来源未提供观测值，图表断线（保 gap），不插值、不前值填充。",
    mandatoryWarnings: [
      ...UNIVERSAL_MANDATORY_WARNINGS,
      "人均 GDP 是产出总量的人均分摊，不反映收入分配、居民实际收入或生活水平。",
    ],
  },

  lifeExpectancy: {
    metricKey: "lifeExpectancy",
    layer: "L1_DEVELOPMENT_LEVEL",
    indicatorRole: "HEALTH_OUTCOME",
    directionality: "HIGHER_COMMONLY_READ_AS_LONGER_LIFE",
    normativeDirectionAllowed: false,
    valueMeaning:
      "出生时预期寿命（岁）：按当年各年龄别死亡率推算的新生儿平均可存活年数，是一个综合健康结果量。",
    allowedLanguage: [
      "出生时预期寿命在该年份为 X 岁。",
      "该序列在观测区间内的变化幅度为 X 岁。",
      "预期寿命是按当年死亡率推算的合成量，不是实际观察到的世代寿命。",
    ],
    forbiddenLanguage: [
      "单独代表医疗制度水平或医疗质量",
      "单独代表生活质量",
      "由某项政策或改革导致",
      "据此判断卫生体系优劣或排名",
      "等同于实际活到的岁数",
    ],
    comparisonEligible: "ELIGIBLE_DESCRIPTIVE_ONLY",
    chartType: "LINE_LEVEL_SINGLE_AXIS",
    zeroMeaning: "理论下界，实际数据中不出现；若出现应视为数据异常并保留原值上报。",
    negativeMeaning: "该指标不应为负；若出现负值视为数据异常，原样保留并标注。",
    missingMeaning: "该年份来源未提供观测值，图表断线（保 gap），不插值。",
    mandatoryWarnings: [
      ...UNIVERSAL_MANDATORY_WARNINGS,
      "预期寿命受营养、公共卫生、战争、疫情等多重因素影响，不可归因于单一制度或政策。",
    ],
  },

  infantMortality: {
    metricKey: "infantMortality",
    layer: "L1_DEVELOPMENT_LEVEL",
    indicatorRole: "HEALTH_OUTCOME",
    directionality: "INVERSE_LOWER_COMMONLY_READ_AS_BETTER_SURVIVAL",
    normativeDirectionAllowed: false,
    valueMeaning:
      "婴儿死亡率（每 1,000 名活产中 1 岁以下死亡数）：反向指标，数值越低代表婴儿存活状况越好。本视图保留原值。",
    allowedLanguage: [
      "婴儿死亡率在该年份为每千活产 X 例。",
      "这是反向指标：数值下降通常被解释为婴儿存活状况改善。",
      "本视图保留原始数值，未做方向反转或归一化处理。",
    ],
    forbiddenLanguage: [
      "对数值做反转、取倒数或方向翻转后展示",
      "转换为得分、评级或百分位",
      "用颜色（红/绿）表达优劣",
      "据此对国家排名",
      "归因于某项具体政策",
    ],
    comparisonEligible: "ELIGIBLE_DESCRIPTIVE_ONLY",
    chartType: "LINE_LEVEL_SINGLE_AXIS",
    zeroMeaning: "理论下界（零婴儿死亡），实际数据中极罕见；若出现原样保留。",
    negativeMeaning: "该指标不应为负；若出现负值视为数据异常，原样保留并标注。",
    missingMeaning: "该年份来源未提供观测值，图表断线（保 gap），不插值。",
    mandatoryWarnings: [
      ...UNIVERSAL_MANDATORY_WARNINGS,
      "这是反向指标：数值越低通常被解释为存活状况越好。本视图不反转、不打分、不用颜色表达优劣。",
    ],
  },

  fertilityRate: {
    metricKey: "fertilityRate",
    layer: "L1_DEVELOPMENT_LEVEL",
    indicatorRole: "DEMOGRAPHIC_STATE",
    directionality: "NO_DEFAULT_VALUE_DIRECTION",
    normativeDirectionAllowed: false,
    valueMeaning:
      "总和生育率（每名妇女平均生育子女数）：描述当年生育强度的人口状态量，本身不含价值方向。",
    allowedLanguage: [
      "总和生育率在该年份为每名妇女 X 个孩子。",
      "该序列在观测区间内呈下降 / 上升 / 平稳形态。",
      "该指标描述人口再生产强度，数值高低本身不构成好坏。",
    ],
    forbiddenLanguage: [
      "生育率高 = 好 或 生育率低 = 好",
      "生育率下降代表社会进步 或 代表社会危机",
      "据此判断人口政策成败",
      "据此判断国家发展阶段优劣",
      "对生育行为作道德或价值评价",
    ],
    comparisonEligible: "ELIGIBLE_DESCRIPTIVE_ONLY",
    chartType: "LINE_LEVEL_SINGLE_AXIS",
    zeroMeaning: "理论下界（无生育），实际数据中不出现；若出现原样保留。",
    negativeMeaning: "该指标不应为负；若出现负值视为数据异常，原样保留并标注。",
    missingMeaning: "该年份来源未提供观测值，图表断线（保 gap），不插值。",
    mandatoryWarnings: [
      ...UNIVERSAL_MANDATORY_WARNINGS,
      "总和生育率无默认价值方向：数值高低不代表好坏，也不能用于评价人口政策成效。",
    ],
  },

  industryShare: {
    metricKey: "industryShare",
    layer: "L1_DEVELOPMENT_LEVEL",
    indicatorRole: "STRUCTURAL_COMPOSITION",
    directionality: "NO_DEFAULT_VALUE_DIRECTION",
    normativeDirectionAllowed: false,
    valueMeaning:
      "工业增加值占 GDP 比重（%）：描述产业结构构成的份额量，仅说明结构占比，不含价值方向。",
    allowedLanguage: [
      "工业增加值占 GDP 比重在该年份为 X%。",
      "该份额在观测区间内上升 / 下降，反映产业结构构成的变化。",
      "份额变化同时受工业自身与其他产业相对变化影响。",
    ],
    forbiddenLanguage: [
      "工业占比越高越发达",
      "工业占比下降代表产业升级 或 代表衰退",
      "据此得出工业化程度排名",
      "据此判断经济结构优劣",
      "等同于制造业竞争力",
    ],
    comparisonEligible: "ELIGIBLE_WITH_STRUCTURAL_CAVEAT",
    chartType: "LINE_LEVEL_SINGLE_AXIS",
    zeroMeaning: "理论下界（无工业增加值），实际数据中不出现；若出现原样保留。",
    negativeMeaning: "该指标不应为负；若出现负值视为数据异常，原样保留并标注。",
    missingMeaning:
      "该年份来源未提供观测值（如 USA 2022 / 2023），图表断线（保 gap），不插值、不复制邻年值。",
    mandatoryWarnings: [
      ...UNIVERSAL_MANDATORY_WARNINGS,
      "这是结构份额，不是绝对规模：份额变化可能来自分子变化，也可能来自其他产业的相对变化。",
      "份额高低无默认优劣方向，不能据此推断产业升级或工业化程度排名。",
    ],
  },

  gdpGrowth: {
    metricKey: "gdpGrowth",
    layer: "L2_DEVELOPMENT_MOMENTUM",
    indicatorRole: "ECONOMIC_MOMENTUM",
    directionality: "SIGNED_ANNUAL_RATE_FACTUAL",
    normativeDirectionAllowed: false,
    valueMeaning:
      "GDP 年增长率（%，不变价）：来源直接发布的官方年率，描述当年经济总量相对上年的变化幅度，带符号。",
    allowedLanguage: [
      "该年份 GDP 增长率为 X%（正 = 相对上年增长，负 = 相对上年收缩）。",
      "这是来源直接发布的官方年率，本视图未做差分、平滑或再计算。",
      "增长率是变化量（change），与 Layer 1 的水平量（level）不可混轴。",
    ],
    forbiddenLanguage: [
      "正增长 = 好、负增长 = 坏",
      "增速波动代表制度质量或治理能力",
      "据此对国家经济表现排名",
      "把年率序列当作金融 K 线 / OHLC 解读",
      "由增长率直接推断居民生活改善",
    ],
    comparisonEligible: "ELIGIBLE_DESCRIPTIVE_ONLY",
    chartType: "BAR_SIGNED_ZERO_BASELINE",
    zeroMeaning: "零增长：当年实际 GDP 与上年持平，是有效观测值，必须保留并显示在零轴上。",
    negativeMeaning:
      "负增长：当年实际 GDP 低于上年，是有效事实观测值，必须原样保留，不得裁剪为 0、不得取绝对值。",
    missingMeaning: "该年份来源未提供观测值，柱缺失（保 gap），不补 0、不插值。",
    mandatoryWarnings: [
      ...UNIVERSAL_MANDATORY_WARNINGS,
      "这是年度变化率（change），不是发展水平（level），不可与 Layer 1 指标同轴比较。",
      "正负号是事实记录，不构成好坏判断；不得作为金融 K 线或涨跌信号解读。",
    ],
  },
};

/** 契约覆盖的指标列表（应与 MAINLINE_METRICS 完全一致） */
export const CONTRACTED_METRICS = Object.keys(
  INDICATOR_SEMANTIC_CONTRACTS,
) as readonly MainlineMetric[];

/** 取单个指标契约（不存在则抛错，禁止静默回退） */
export function getIndicatorContract(metricKey: MainlineMetric): IndicatorSemanticContract {
  const contract = INDICATOR_SEMANTIC_CONTRACTS[metricKey];
  if (!contract) {
    throw new Error(`INDICATOR_CONTRACT_MISSING: ${metricKey}`);
  }
  return contract;
}

/**
 * 交叉校验：契约声明的 layer / directionality 必须与 17D.6 冻结契约一致。
 * 返回不一致清单（空数组 = 一致）。供测试与 RC 门禁调用。
 */
export function auditContractConsistency(): string[] {
  const issues: string[] = [];

  for (const metric of MAINLINE_METRICS) {
    const contract = INDICATOR_SEMANTIC_CONTRACTS[metric];
    if (!contract) {
      issues.push(`MISSING_CONTRACT: ${metric}`);
      continue;
    }
    if (contract.metricKey !== metric) {
      issues.push(`METRIC_KEY_MISMATCH: ${metric} declares ${contract.metricKey}`);
    }
    if (contract.layer !== METRIC_TO_LAYER[metric]) {
      issues.push(
        `LAYER_MISMATCH: ${metric} contract=${contract.layer} frozen=${METRIC_TO_LAYER[metric]}`,
      );
    }
    if (contract.directionality !== METRIC_DIRECTIONALITY[metric]) {
      issues.push(
        `DIRECTIONALITY_MISMATCH: ${metric} contract=${contract.directionality} frozen=${METRIC_DIRECTIONALITY[metric]}`,
      );
    }
    if (contract.normativeDirectionAllowed !== false) {
      issues.push(`NORMATIVE_DIRECTION_MUST_BE_FALSE: ${metric}`);
    }
    if (contract.forbiddenLanguage.length === 0) {
      issues.push(`EMPTY_FORBIDDEN_LANGUAGE: ${metric}`);
    }
    if (contract.mandatoryWarnings.length < UNIVERSAL_MANDATORY_WARNINGS.length) {
      issues.push(`MANDATORY_WARNINGS_TOO_FEW: ${metric}`);
    }
    for (const universal of UNIVERSAL_MANDATORY_WARNINGS) {
      if (!contract.mandatoryWarnings.includes(universal)) {
        issues.push(`MISSING_UNIVERSAL_WARNING: ${metric}`);
        break;
      }
    }
  }

  const extra = Object.keys(INDICATOR_SEMANTIC_CONTRACTS).filter(
    (key) => !(MAINLINE_METRICS as readonly string[]).includes(key),
  );
  for (const key of extra) {
    issues.push(`UNEXPECTED_CONTRACT_ENTRY: ${key}`);
  }

  return issues;
}

/** 构造指标展示时必须附带的警示文本（含比较场景追加项） */
export function buildMandatoryWarnings(
  metricKey: MainlineMetric,
  options?: { comparisonMode?: boolean },
): string[] {
  const contract = getIndicatorContract(metricKey);
  const warnings = [...contract.mandatoryWarnings];
  if (options?.comparisonMode) {
    for (const warning of COMPARISON_MANDATORY_WARNINGS) {
      if (!warnings.includes(warning)) {
        warnings.push(warning);
      }
    }
  }
  return warnings;
}
