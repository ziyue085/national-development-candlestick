export type TrajShape =
  | "rise"
  | "fall"
  | "n"
  | "u"
  | "catchup"
  | "plateau"
  | "volatile";

export interface DimTraj {
  start: number; // 1950 年隐含分（0-100）
  end: number; // 2025 年隐含分
  shape: TrajShape;
  vol: number; // 维度层面的确定性噪声幅度
}

export interface Shock {
  year: number;
  magnitude: number;
  halfWidth: number;
  dims: string[];
}

export interface CountryProfile {
  code: string;
  dims: Record<string, DimTraj>;
  shocks: Shock[];
}

/**
 * 每国维度轨迹画像。仅用于演示数据生成，不代表真实历史评价。
 * 通过 start/end/shape 控制长期形态，shocks 注入局部冲击（与 events.ts 的事件标记相互独立，仅增强真实感）。
 */
export const COUNTRY_PROFILES: Record<string, CountryProfile> = {
  CN: {
    code: "CN",
    dims: {
      economy: { start: 18, end: 82, shape: "catchup", vol: 2.5 },
      fiscalFinance: { start: 35, end: 62, shape: "rise", vol: 3 },
      populationHumanCapital: { start: 25, end: 70, shape: "rise", vol: 2 },
      technologyInnovation: { start: 12, end: 72, shape: "catchup", vol: 3 },
      socialDevelopment: { start: 20, end: 65, shape: "rise", vol: 3 },
      governance: { start: 30, end: 70, shape: "rise", vol: 3 },
      externalSecurity: { start: 40, end: 60, shape: "rise", vol: 4 },
      resourcesEnvironment: { start: 45, end: 58, shape: "rise", vol: 3 },
    },
    shocks: [
      { year: 1961, magnitude: 12, halfWidth: 3, dims: ["economy", "socialDevelopment"] },
      { year: 1976, magnitude: 5, halfWidth: 2, dims: ["economy", "governance"] },
      { year: 1998, magnitude: 4, halfWidth: 2, dims: ["economy", "fiscalFinance"] },
      { year: 2008, magnitude: 3, halfWidth: 2, dims: ["economy"] },
      { year: 2020, magnitude: 5, halfWidth: 2, dims: ["economy", "socialDevelopment", "externalSecurity"] },
    ],
  },
  US: {
    code: "US",
    dims: {
      economy: { start: 70, end: 82, shape: "n", vol: 3 },
      fiscalFinance: { start: 72, end: 60, shape: "fall", vol: 4 },
      populationHumanCapital: { start: 78, end: 80, shape: "plateau", vol: 2 },
      technologyInnovation: { start: 70, end: 90, shape: "rise", vol: 3 },
      socialDevelopment: { start: 70, end: 66, shape: "n", vol: 3 },
      governance: { start: 80, end: 72, shape: "fall", vol: 4 },
      externalSecurity: { start: 85, end: 65, shape: "fall", vol: 5 },
      resourcesEnvironment: { start: 70, end: 60, shape: "fall", vol: 3 },
    },
    shocks: [
      { year: 1973, magnitude: 6, halfWidth: 2, dims: ["economy", "resourcesEnvironment"] },
      { year: 1980, magnitude: 4, halfWidth: 2, dims: ["economy", "fiscalFinance"] },
      { year: 2001, magnitude: 5, halfWidth: 2, dims: ["externalSecurity", "economy"] },
      { year: 2008, magnitude: 10, halfWidth: 3, dims: ["fiscalFinance", "economy", "socialDevelopment"] },
      { year: 2020, magnitude: 6, halfWidth: 2, dims: ["economy", "socialDevelopment", "fiscalFinance"] },
    ],
  },
  JP: {
    code: "JP",
    dims: {
      economy: { start: 30, end: 60, shape: "n", vol: 3 },
      fiscalFinance: { start: 45, end: 40, shape: "fall", vol: 4 },
      populationHumanCapital: { start: 55, end: 78, shape: "rise", vol: 2 },
      technologyInnovation: { start: 35, end: 85, shape: "rise", vol: 3 },
      socialDevelopment: { start: 60, end: 75, shape: "rise", vol: 2 },
      governance: { start: 70, end: 72, shape: "plateau", vol: 3 },
      externalSecurity: { start: 50, end: 55, shape: "rise", vol: 4 },
      resourcesEnvironment: { start: 55, end: 60, shape: "rise", vol: 3 },
    },
    shocks: [
      { year: 1973, magnitude: 5, halfWidth: 2, dims: ["resourcesEnvironment", "economy"] },
      { year: 1990, magnitude: 16, halfWidth: 3, dims: ["economy", "fiscalFinance"] },
      { year: 2011, magnitude: 8, halfWidth: 2, dims: ["economy", "resourcesEnvironment", "externalSecurity"] },
    ],
  },
  DE: {
    code: "DE",
    dims: {
      economy: { start: 55, end: 78, shape: "rise", vol: 3 },
      fiscalFinance: { start: 65, end: 62, shape: "n", vol: 3 },
      populationHumanCapital: { start: 70, end: 82, shape: "rise", vol: 2 },
      technologyInnovation: { start: 65, end: 88, shape: "rise", vol: 3 },
      socialDevelopment: { start: 70, end: 80, shape: "rise", vol: 2 },
      governance: { start: 75, end: 80, shape: "rise", vol: 3 },
      externalSecurity: { start: 55, end: 65, shape: "rise", vol: 4 },
      resourcesEnvironment: { start: 65, end: 72, shape: "rise", vol: 3 },
    },
    shocks: [
      { year: 1990, magnitude: 8, halfWidth: 4, dims: ["economy", "fiscalFinance"] },
      { year: 2008, magnitude: 8, halfWidth: 3, dims: ["economy", "externalSecurity"] },
      { year: 2015, magnitude: 5, halfWidth: 3, dims: ["populationHumanCapital", "socialDevelopment"] },
      { year: 2022, magnitude: 9, halfWidth: 2, dims: ["resourcesEnvironment", "economy", "externalSecurity"] },
    ],
  },
  GB: {
    code: "GB",
    dims: {
      economy: { start: 68, end: 72, shape: "plateau", vol: 3 },
      fiscalFinance: { start: 70, end: 58, shape: "fall", vol: 4 },
      populationHumanCapital: { start: 75, end: 78, shape: "plateau", vol: 2 },
      technologyInnovation: { start: 68, end: 80, shape: "rise", vol: 3 },
      socialDevelopment: { start: 70, end: 64, shape: "fall", vol: 3 },
      governance: { start: 78, end: 68, shape: "fall", vol: 4 },
      externalSecurity: { start: 75, end: 60, shape: "fall", vol: 4 },
      resourcesEnvironment: { start: 65, end: 62, shape: "plateau", vol: 3 },
    },
    shocks: [
      { year: 1979, magnitude: 5, halfWidth: 3, dims: ["economy", "governance", "socialDevelopment"] },
      { year: 1992, magnitude: 5, halfWidth: 2, dims: ["fiscalFinance", "externalSecurity"] },
      { year: 2008, magnitude: 8, halfWidth: 3, dims: ["fiscalFinance", "economy"] },
      { year: 2016, magnitude: 8, halfWidth: 3, dims: ["governance", "externalSecurity", "economy"] },
    ],
  },
  RU: {
    code: "RU",
    dims: {
      economy: { start: 60, end: 55, shape: "u", vol: 5 },
      fiscalFinance: { start: 65, end: 45, shape: "u", vol: 6 },
      populationHumanCapital: { start: 65, end: 60, shape: "u", vol: 3 },
      technologyInnovation: { start: 70, end: 55, shape: "u", vol: 4 },
      socialDevelopment: { start: 55, end: 50, shape: "u", vol: 4 },
      governance: { start: 60, end: 55, shape: "u", vol: 5 },
      externalSecurity: { start: 65, end: 40, shape: "fall", vol: 6 },
      resourcesEnvironment: { start: 70, end: 62, shape: "u", vol: 4 },
    },
    shocks: [
      { year: 1991, magnitude: 30, halfWidth: 5, dims: ["economy", "fiscalFinance", "socialDevelopment", "governance", "technologyInnovation"] },
      { year: 1998, magnitude: 15, halfWidth: 3, dims: ["fiscalFinance", "economy"] },
      { year: 2014, magnitude: 8, halfWidth: 3, dims: ["externalSecurity", "economy"] },
      { year: 2022, magnitude: 20, halfWidth: 3, dims: ["externalSecurity", "economy", "technologyInnovation"] },
    ],
  },
  IN: {
    code: "IN",
    dims: {
      economy: { start: 20, end: 60, shape: "catchup", vol: 3 },
      fiscalFinance: { start: 30, end: 50, shape: "rise", vol: 4 },
      populationHumanCapital: { start: 25, end: 60, shape: "rise", vol: 3 },
      technologyInnovation: { start: 15, end: 58, shape: "catchup", vol: 3 },
      socialDevelopment: { start: 18, end: 48, shape: "rise", vol: 4 },
      governance: { start: 35, end: 55, shape: "rise", vol: 4 },
      externalSecurity: { start: 45, end: 55, shape: "rise", vol: 4 },
      resourcesEnvironment: { start: 50, end: 55, shape: "rise", vol: 3 },
    },
    shocks: [
      { year: 1991, magnitude: 10, halfWidth: 4, dims: ["economy", "governance"] },
      { year: 2008, magnitude: 3, halfWidth: 2, dims: ["economy", "fiscalFinance"] },
      { year: 2016, magnitude: 5, halfWidth: 2, dims: ["economy", "governance", "socialDevelopment"] },
      { year: 2020, magnitude: 5, halfWidth: 2, dims: ["economy", "socialDevelopment", "technologyInnovation"] },
    ],
  },
};

/** 各维度数据的“最早可得年份”（基础值，按国家发展阶段上移） */
export const DIM_DATA_START_BASE: Record<string, number> = {
  economy: 1950,
  fiscalFinance: 1950,
  externalSecurity: 1950,
  populationHumanCapital: 1952,
  technologyInnovation: 1955,
  resourcesEnvironment: 1955,
  socialDevelopment: 1960,
  governance: 1962,
};

/** 国家数据可得性偏移（发展中/转型国家数据更晚、更稀疏） */
export const COUNTRY_DATA_OFFSET: Record<string, number> = {
  US: 0,
  JP: 0,
  DE: 0,
  GB: 0,
  CN: 3,
  RU: 2,
  IN: 6,
};
