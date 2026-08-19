// 国家基础定义
export interface Country {
  code: string;
  name: string;
  region: string;
  developmentGroup?: string;
  startYear: number;
  endYear: number;
  /** 备注：用于说明该演示条目的特征，避免被误读为真实评价 */
  note?: string;
}
