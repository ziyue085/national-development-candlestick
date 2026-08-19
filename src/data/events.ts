import type { HistoricalEvent } from "../models/event";

/**
 * 演示用历史事件。事件仅用于原型展示交互，不代表对真实历史的权威判断，
 * 部分事件带有 disputed 标记以体现学术/政治争议。
 * impact.dimensions 引用维度 id，影响方向与强度用于 Volume 与阶段分析。
 */
export const EVENTS: HistoricalEvent[] = [
  // —— 中国 CN ——
  { id: "CN-1978-reform", countryCode: "CN", year: 1978, title: "改革开放启动", description: "十一届三中全会确立以经济建设为中心，农村家庭联产承包与对外开放起步。", type: "economicReform", impact: { direction: "positive", magnitude: 5, dimensions: ["economy", "governance"] }, source: "演示数据" },
  { id: "CN-1980-sez", countryCode: "CN", year: 1980, title: "设立经济特区", description: "深圳等经济特区设立，成为外向型工业化的窗口。", type: "economicReform", impact: { direction: "positive", magnitude: 4, dimensions: ["economy", "technologyInnovation"] }, source: "演示数据" },
  { id: "CN-1989-shock", countryCode: "CN", year: 1989, title: "治理整顿与波动", description: "增速放缓、通胀回落，进入调整期。", type: "socialCrisis", impact: { direction: "mixed", magnitude: 3, dimensions: ["economy", "socialDevelopment"] }, disputed: true, source: "演示数据" },
  { id: "CN-1994-tax", countryCode: "CN", year: 1994, title: "分税制改革", description: "重建中央财政收入基础，强化国家财政汲取能力。", type: "politicalReform", impact: { direction: "positive", magnitude: 3, dimensions: ["fiscalFinance", "governance"] }, source: "演示数据" },
  { id: "CN-2001-wto", countryCode: "CN", year: 2001, title: "加入 WTO", description: "全面融入全球供应链，出口与制造业高速扩张。", type: "internationalAgreement", impact: { direction: "positive", magnitude: 5, dimensions: ["economy", "externalSecurity", "technologyInnovation"] }, source: "演示数据" },
  { id: "CN-2008-stimulus", countryCode: "CN", year: 2008, title: "四万亿刺激", description: "金融危机后强刺激稳住增长，但债务与产能问题累积。", type: "financialCrisis", impact: { direction: "mixed", magnitude: 4, dimensions: ["economy", "fiscalFinance"] }, source: "演示数据" },
  { id: "CN-2013-bri", countryCode: "CN", year: 2013, title: "一带一路倡议", description: "拓展对外基础设施与地缘经济联系。", type: "internationalAgreement", impact: { direction: "positive", magnitude: 3, dimensions: ["externalSecurity", "economy"] }, source: "演示数据" },
  { id: "CN-2015-stock", countryCode: "CN", year: 2015, title: "股市异常波动", description: "杠杆牛市破裂，暴露金融脆弱性。", type: "financialCrisis", impact: { direction: "negative", magnitude: 3, dimensions: ["fiscalFinance"] }, source: "演示数据" },
  { id: "CN-2020-covid", countryCode: "CN", year: 2020, title: "新冠疫情防控", description: "疫情冲击后率先复产，外部依赖与产业链安全议题上升。", type: "naturalDisaster", impact: { direction: "mixed", magnitude: 4, dimensions: ["economy", "externalSecurity", "socialDevelopment"] }, disputed: true, source: "演示数据" },

  // —— 美国 US ——
  { id: "US-1971-bretton", countryCode: "US", year: 1971, title: "布雷顿森林体系终结", description: "美元与黄金脱钩，全球货币体系进入浮动汇率时代。", type: "internationalAgreement", impact: { direction: "mixed", magnitude: 3, dimensions: ["fiscalFinance", "externalSecurity"] }, source: "演示数据" },
  { id: "US-1973-oil", countryCode: "US", year: 1973, title: "石油危机", description: "油价飙升引发滞胀，冲击经济稳定性。", type: "externalShock", impact: { direction: "negative", magnitude: 4, dimensions: ["economy", "resourcesEnvironment"] }, source: "演示数据" },
  { id: "US-1980-reagan", countryCode: "US", year: 1980, title: "里根经济学", description: "减税与放松管制，推动新一轮扩张。", type: "economicReform", impact: { direction: "positive", magnitude: 3, dimensions: ["economy", "governance"] }, source: "演示数据" },
  { id: "US-2001-911", countryCode: "US", year: 2001, title: "9·11 事件", description: "本土安全冲击，地缘与国防政策转向。", type: "war", impact: { direction: "negative", magnitude: 4, dimensions: ["externalSecurity"] }, source: "演示数据" },
  { id: "US-2008-crisis", countryCode: "US", year: 2008, title: "次贷危机", description: "房地产泡沫破裂引发全球金融危机。", type: "financialCrisis", impact: { direction: "negative", magnitude: 5, dimensions: ["fiscalFinance", "economy", "socialDevelopment"] }, source: "演示数据" },
  { id: "US-2020-covid", countryCode: "US", year: 2020, title: "新冠疫情", description: "公共卫生危机叠加财政货币大扩张。", type: "naturalDisaster", impact: { direction: "mixed", magnitude: 4, dimensions: ["economy", "socialDevelopment", "fiscalFinance"] }, source: "演示数据" },

  // —— 日本 JP ——
  { id: "JP-1960-growth", countryCode: "JP", year: 1960, title: "国民收入倍增计划", description: "高速工业化与出口导向战略确立。", type: "economicReform", impact: { direction: "positive", magnitude: 4, dimensions: ["economy", "technologyInnovation"] }, source: "演示数据" },
  { id: "JP-1973-oil", countryCode: "JP", year: 1973, title: "石油危机", description: "资源高度依赖暴露脆弱性，倒逼节能与技术升级。", type: "externalShock", impact: { direction: "negative", magnitude: 3, dimensions: ["resourcesEnvironment", "economy"] }, source: "演示数据" },
  { id: "JP-1985-plaza", countryCode: "JP", year: 1985, title: "广场协议", description: "日元大幅升值，资产泡沫积聚。", type: "internationalAgreement", impact: { direction: "mixed", magnitude: 3, dimensions: ["economy", "fiscalFinance"] }, source: "演示数据" },
  { id: "JP-1990-bubble", countryCode: "JP", year: 1990, title: "泡沫破裂", description: "资产价格崩溃，进入失去的十年乃至更久。", type: "financialCrisis", impact: { direction: "negative", magnitude: 5, dimensions: ["economy", "fiscalFinance"] }, source: "演示数据" },
  { id: "JP-2011-quake", countryCode: "JP", year: 2011, title: "东日本大地震", description: "灾害与核事故冲击供应链与能源策略。", type: "naturalDisaster", impact: { direction: "negative", magnitude: 4, dimensions: ["economy", "resourcesEnvironment", "externalSecurity"] }, source: "演示数据" },

  // —— 德国 DE ——
  { id: "DE-1990-unity", countryCode: "DE", year: 1990, title: "两德统一", description: "东部重建带来财政压力，但扩大统一市场。", type: "politicalReform", impact: { direction: "mixed", magnitude: 4, dimensions: ["governance", "fiscalFinance", "economy"] }, source: "演示数据" },
  { id: "DE-2008-crisis", countryCode: "DE", year: 2008, title: "全球金融危机", description: "出口依赖使制造业受重创，随后稳健恢复。", type: "financialCrisis", impact: { direction: "negative", magnitude: 4, dimensions: ["economy", "externalSecurity"] }, source: "演示数据" },
  { id: "DE-2015-refugee", countryCode: "DE", year: 2015, title: "难民危机", description: "人口结构补充与社会融合压力并存。", type: "demographicShift", impact: { direction: "mixed", magnitude: 3, dimensions: ["populationHumanCapital", "socialDevelopment"] }, disputed: true, source: "演示数据" },
  { id: "DE-2022-energy", countryCode: "DE", year: 2022, title: "能源危机", description: "对俄能源断供冲击工业成本与民生。", type: "externalShock", impact: { direction: "negative", magnitude: 4, dimensions: ["resourcesEnvironment", "economy", "externalSecurity"] }, source: "演示数据" },

  // —— 英国 GB ——
  { id: "GB-1979-thatcher", countryCode: "GB", year: 1979, title: "撒切尔改革", description: "私有化与去工业化，金融服务业主导增强。", type: "economicReform", impact: { direction: "mixed", magnitude: 3, dimensions: ["economy", "governance", "socialDevelopment"] }, disputed: true, source: "演示数据" },
  { id: "GB-1992-erm", countryCode: "GB", year: 1992, title: "退出欧洲汇率机制", description: "货币投机冲击下的政策失败。", type: "financialCrisis", impact: { direction: "negative", magnitude: 3, dimensions: ["fiscalFinance", "externalSecurity"] }, source: "演示数据" },
  { id: "GB-2008-crisis", countryCode: "GB", year: 2008, title: "金融危机", description: " banking 体系受创，财政紧缩随之而来。", type: "financialCrisis", impact: { direction: "negative", magnitude: 4, dimensions: ["fiscalFinance", "economy"] }, source: "演示数据" },
  { id: "GB-2016-brexit", countryCode: "GB", year: 2016, title: "脱欧公投", description: "制度与贸易关系重构，不确定性上升。", type: "politicalReform", impact: { direction: "mixed", magnitude: 4, dimensions: ["governance", "externalSecurity", "economy"] }, disputed: true, source: "演示数据" },

  // —— 苏联/俄罗斯 RU ——
  { id: "RU-1991-collapse", countryCode: "RU", year: 1991, title: "苏联解体", description: "超级大国解体，制度与产出剧烈收缩。", type: "politicalReform", impact: { direction: "negative", magnitude: 5, dimensions: ["governance", "economy", "socialDevelopment"] }, source: "演示数据" },
  { id: "RU-1998-default", countryCode: "RU", year: 1998, title: "主权债务违约", description: "财政与金融体系统性崩溃。", type: "financialCrisis", impact: { direction: "negative", magnitude: 5, dimensions: ["fiscalFinance", "economy"] }, source: "演示数据" },
  { id: "RU-2000-putin", countryCode: "RU", year: 2000, title: "强国家能力建设", description: "能源景气下国家能力回升。", type: "leadershipTransition", impact: { direction: "positive", magnitude: 3, dimensions: ["governance", "externalSecurity"] }, source: "演示数据" },
  { id: "RU-2014-sanction", countryCode: "RU", year: 2014, title: " Crimea 与制裁", description: "地缘冲突引发西方制裁，外部安全收紧。", type: "sanction", impact: { direction: "negative", magnitude: 4, dimensions: ["externalSecurity", "economy"] }, disputed: true, source: "演示数据" },
  { id: "RU-2022-ukraine", countryCode: "RU", year: 2022, title: "乌克兰战争与全面制裁", description: "大规模战争与极限制裁，外部与技术环境急剧恶化。", type: "war", impact: { direction: "negative", magnitude: 5, dimensions: ["externalSecurity", "economy", "technologyInnovation"] }, disputed: true, source: "演示数据" },

  // —— 印度 IN ——
  { id: "IN-1991-liberalization", countryCode: "IN", year: 1991, title: "经济自由化", description: "放弃许可管制，开启市场化改革。", type: "economicReform", impact: { direction: "positive", magnitude: 4, dimensions: ["economy", "governance"] }, source: "演示数据" },
  { id: "IN-2008-crisis", countryCode: "IN", year: 2008, title: "全球金融危机", description: "金融体系相对隔离，冲击小于发达国家。", type: "financialCrisis", impact: { direction: "mixed", magnitude: 2, dimensions: ["economy", "fiscalFinance"] }, source: "演示数据" },
  { id: "IN-2016-demon", countryCode: "IN", year: 2016, title: "废钞令", description: "现金去货币化冲击非正式经济。", type: "politicalReform", impact: { direction: "mixed", magnitude: 3, dimensions: ["governance", "economy", "socialDevelopment"] }, disputed: true, source: "演示数据" },
  { id: "IN-2020-covid", countryCode: "IN", year: 2020, title: "新冠疫情", description: "公共卫生与就业受重创，数字基建加速。", type: "naturalDisaster", impact: { direction: "mixed", magnitude: 4, dimensions: ["economy", "socialDevelopment", "technologyInnovation"] }, source: "演示数据" },
];

export const EVENTS_BY_COUNTRY: Record<string, HistoricalEvent[]> = EVENTS.reduce(
  (acc, e) => {
    (acc[e.countryCode] ||= []).push(e);
    return acc;
  },
  {} as Record<string, HistoricalEvent[]>
);
