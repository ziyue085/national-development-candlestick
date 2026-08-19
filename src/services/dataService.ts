import type { Country } from "../models/country";
import type { AnnualIndicatorValue } from "../models/analysis";
import type { HistoricalEvent } from "../models/event";
import { COUNTRIES } from "../data/countries";
import { getMockCountryData } from "../data/mockDataGenerator";
import { EVENTS_BY_COUNTRY } from "../data/events";

export interface CountryDataProvider {
  getCountries(): Promise<Country[]>;
  getAnnualIndicatorData(params: {
    countryCodes: string[];
    startYear: number;
    endYear: number;
    indicatorIds?: string[];
  }): Promise<AnnualIndicatorValue[]>;
  getHistoricalEvents(params: {
    countryCodes: string[];
    startYear: number;
    endYear: number;
  }): Promise<HistoricalEvent[]>;
}

/** 演示用模拟 Provider。未来可用 WorldBankDataProvider / IMFDataProvider / OWIDDataProvider 替换，页面组件无需改动。 */
export class MockCountryDataProvider implements CountryDataProvider {
  async getCountries(): Promise<Country[]> {
    return COUNTRIES;
  }

  async getAnnualIndicatorData(params: {
    countryCodes: string[];
    startYear: number;
    endYear: number;
    indicatorIds?: string[];
  }): Promise<AnnualIndicatorValue[]> {
    const codes = params.countryCodes?.length ? params.countryCodes : COUNTRIES.map((c) => c.code);
    const out: AnnualIndicatorValue[] = [];
    for (const code of codes) {
      const rows = getMockCountryData(code).filter(
        (r) =>
          r.year >= params.startYear &&
          r.year <= params.endYear &&
          (!params.indicatorIds || params.indicatorIds.includes(r.indicatorId))
      );
      out.push(...rows);
    }
    return out;
  }

  async getHistoricalEvents(params: {
    countryCodes: string[];
    startYear: number;
    endYear: number;
  }): Promise<HistoricalEvent[]> {
    const codes = params.countryCodes?.length ? params.countryCodes : Object.keys(EVENTS_BY_COUNTRY);
    const out: HistoricalEvent[] = [];
    for (const code of codes) {
      for (const e of EVENTS_BY_COUNTRY[code] ?? []) {
        if (e.year >= params.startYear && e.year <= params.endYear) out.push(e);
      }
    }
    return out;
  }
}

// 当前使用模拟 Provider。接入真实数据时只需替换此实例（保留接口）。
export const dataProvider: CountryDataProvider = new MockCountryDataProvider();
