export type EventType =
  | "economicReform"
  | "politicalReform"
  | "financialCrisis"
  | "war"
  | "sanction"
  | "technologyBreakthrough"
  | "demographicShift"
  | "industrialization"
  | "socialCrisis"
  | "naturalDisaster"
  | "leadershipTransition"
  | "internationalAgreement"
  | "externalShock"
  | "other";

export interface EventImpact {
  direction: "positive" | "negative" | "mixed";
  /** 影响强度 1-5 */
  magnitude: 1 | 2 | 3 | 4 | 5;
  /** 受影响的维度 id 列表 */
  dimensions: string[];
}

export interface HistoricalEvent {
  id: string;
  countryCode: string;
  year: number;
  title: string;
  description: string;
  type: EventType;
  impact: EventImpact;
  source?: string;
  /** 是否存在学术/政治争议 */
  disputed?: boolean;
}
