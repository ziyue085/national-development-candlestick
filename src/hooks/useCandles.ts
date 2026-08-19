import { useMemo } from "react";
import { useStore } from "../store";
import { buildCandles } from "../services/candleService";
import type { DevelopmentCandle } from "../models/candle";

/** 根据当前配置派生某国的 DevelopmentCandle 列表（memo） */
export function useCandles(code: string): DevelopmentCandle[] {
  const db = useStore((s) => s.db);
  const config = useStore((s) => s.config);
  const allEvents = useStore((s) => s.allEvents);

  return useMemo(() => {
    if (!db) return [];
    const events = allEvents.filter(
      (e) => e.countryCode === code && e.year >= config.startYear && e.year <= config.endYear
    );
    return buildCandles({
      db,
      code,
      period: config.candlePeriod,
      startYear: config.startYear,
      endYear: config.endYear,
      metric: config.selectedMetric,
      weights: config.weights,
      events,
    });
  }, [
    db,
    code,
    config.candlePeriod,
    config.startYear,
    config.endYear,
    config.selectedMetric,
    config.weights,
    allEvents,
  ]);
}
