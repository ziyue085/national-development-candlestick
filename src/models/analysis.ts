// 年际原始指标值（数据服务层返回的最小单元）
export interface AnnualIndicatorValue {
  countryCode: string;
  year: number;
  indicatorId: string;
  rawValue: number | null;
  /** 标准化后的 0-100 分值；缺失为 null */
  normalizedValue: number | null;
  confidence: number;
  /** 是否为估算/插值数据 */
  estimated?: boolean;
  source?: string;
}

// 某一年的国家发展评分（已聚合到维度与综合）
export interface AnnualDevelopmentScore {
  countryCode: string;
  year: number;
  /**
   * 综合分值 0-100。
   * 字段名 totalScore 为历史兼容保留；Phase 8 真实 Pilot 的正式对外名称是
   * 「三维度不完整真实数据 Pilot 得分 / Partial Three-Dimension Real-Data Pilot Score」，
   * 禁止在 UI / 报告 / 导出中称其为「国家发展指数 / 完整综合指数 / 全球国家发展评分」。
   */
  totalScore: number;
  dimensionScores: Record<string, number>;
  /** 0-1 数据覆盖率 */
  dataCoverage: number;
  confidence: number;
}

/**
 * 评分范围标签（Phase 8.10.2B）：用于 UI / 报告 / 导出的正式得分名称。
 * isCompleteComposite=false 时，禁止称其为完整国家发展指数或全球排名。
 */
export interface ScoreScopeLabel {
  completeDimensionCount: number;
  partialDimensionCount: number;
  missingDimensionCount: number;
  displayName: string;
  isCompleteComposite: boolean;
}

// K 线周期（年）
export type CandlePeriod = 1 | 5 | 10;

// 比较模式
// - historicalSelf：同一国家、同一指标、固定参考期的纵向标准化
// - globalPeers：Phase 7 fixture dry-run 用（同年全部样本横截面）
// - regionalPeers / developmentPeers：区域/发展阶段同行（Phase 8 真实 Pilot 禁用，样本不足）
// - pilotCrossSection：Phase 8 真实 Pilot 专用，同年、四个试点国家横截面（最低样本 3，禁用"全球排名"表述）
export type ComparisonMode =
  | "historicalSelf"
  | "globalPeers"
  | "regionalPeers"
  | "developmentPeers"
  | "pilotCrossSection";

// 主视图选中的指标：composite=综合得分（名称按模式动态决定，参见 getCompositeScoreLabel），或某个维度 id
export type SelectedMetric = "composite" | string;

// 全局分析配置（即用户状态，持久化到 localStorage）
export interface AnalysisConfig {
  countryCodes: string[];
  startYear: number;
  endYear: number;
  candlePeriod: CandlePeriod;
  comparisonMode: ComparisonMode;
  /** 主图当前展示的指标：综合得分或单一维度 */
  selectedMetric: SelectedMetric;
  /** 叠加显示的维度（主图叠加线，可选） */
  overlayDimensions: string[];
  /** 维度权重（key=维度 id，value=相对权重，运行时归一化） */
  weights: Record<string, number>;
  /** 当前权重方案名 */
  weightPreset: string;
  showEvents: boolean;
  showVolume: boolean;
  showTrend: boolean;
  showMA: boolean;
  /**
   * 联合动能状态轨道（Phase 11 展示层）：在正式 K 线下方增加独立状态轨道，
   * 仅展示 A/B/C/D 类别状态，与正式 OHLC 数值轴完全隔离。
   * 默认开启（主表达）。不进入正式 Close / Open / High / Low / 评分 / 排名。
   */
  showJointStateTrack: boolean;
  /**
   * 年度状态背景色带（Phase 11 展示层）：可选低透明度背景层。
   * 与状态轨道为独立开关，默认关闭（CHN 长期 A 状态易视觉干扰）。
   */
  showJointStateBackground: boolean;
  /**
   * 资本形成按需研究轨道（Phase 14 展示层）：在正式 K 线下方增加独立的
   * 「固定资本形成占 GDP（连续值）+ 本国中位数参考 + 轻量 high/low 上下文」轨道。
   * 默认关闭（按需、on-demand）；与 showJointStateTrack / showJointStateBackground
   * 为相互独立开关。
   * 永久边界：不进入正式 Close / Open / High / Low / 评分 / 排名 / K 线；
   * 不绘制 I1–I4 第二状态轨道；资本形成占 GDP 是结构性比例，不是资本回报率/投资效率；
   * 高≠更好，低≠不足。
   */
  showCapitalFormationTrack: boolean;
  /**
   * 国家分析摘要面板（Phase 15 实验原型）：轻量结构化摘要 + 可展开分析步骤。
   * 默认关闭（实验性、受控开关）；仅通过隔离组件渲染，不强制正式集成。
   * 内容由规则驱动、可复核，不生成优劣评分/排名/预测/因果结论/NDRI。
   */
  showAnalysisSummary: boolean;
  /** 当前选中的 K 线（用于右侧详情），null=未选中 */
  selectedCandleId: string | null;
}
