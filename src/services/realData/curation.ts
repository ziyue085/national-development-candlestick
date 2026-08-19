import type {
  RawObservation,
  ObservationStatus,
  ObservationQuality,
  SourceConflictRecord,
  IndicatorRegistryEntry,
} from "../../data/real/types";
import { SOURCE_REGISTRY_MAP } from "../../data/real/sourceRegistry";

/** Curator 组件版本（canonical semver，Phase 8.10.6 冻结）。
 *  legacy: none — 首次版本化 */
export const CURATOR_VERSION = "1.0.0";

export interface CuratedPoint {
  indicatorId: string;
  countryCode: string;
  year: number;
  value: number | null;
  status: ObservationStatus;
  sourceId: string;
  vintage: string;
  quality: ObservationQuality;
  qualityFlags: string[];
}

export type CuratedDataset = Record<string, Record<string, Record<number, CuratedPoint>>>;

const STATUS_SCORE: Record<ObservationStatus, number> = {
  observed: 1,
  officialUnspecified: 0.9, // World Bank WDI 通常不区分 observed/estimate，按官方值但状态未披露处理
  officialEstimate: 0.8,
  modeledEstimate: 0.6,
  provisional: 0.7,
  interpolated: 0.4,
  imputed: 0.4,
  forecast: 0.1,
  missing: 0,
};

const MULTILATERAL = new Set(["WORLD_BANK_WDI", "UN_POP_DIV", "WHO", "OECD", "ILOSTAT", "UNESCO_UIS", "UNU_WIDER"]);

function computeQuality(obs: RawObservation): ObservationQuality {
  const src = SOURCE_REGISTRY_MAP[obs.sourceId];
  const sourceReliability =
    src?.status === "approved" ? 1 : src?.status === "candidate" ? 0.8 : src?.status === "restricted" ? 0.5 : 0.1;
  const definitionMatch = obs.qualityFlags.some((f) => f.startsWith("unit_mismatch")) ? 0.5 : 1;
  const temporalComparability = 1; // 断点在别处登记，默认无可比性破坏
  const crossCountryComparability = MULTILATERAL.has(obs.sourceId) ? 0.9 : 0.7;
  const observationStatusScore = STATUS_SCORE[obs.observationStatus];
  const revisionStability = 0.8;
  const total =
    (sourceReliability +
      definitionMatch +
      temporalComparability +
      crossCountryComparability +
      observationStatusScore +
      revisionStability) /
    6;
  return {
    sourceReliability,
    definitionMatch,
    temporalComparability,
    crossCountryComparability,
    observationStatusScore,
    revisionStability,
    total: Math.round(total * 100) / 100,
  };
}

/**
 * curation 层（staged → curated）：
 * - 来源选择：对每个 (indicator, country, year)，取 sourcePriority 中首个非缺失值来源；
 * - 来源冲突：若 ≥2 个来源均有值且相对差 > 5%，生成 SourceConflictRecord（选最高优先级，不自动平均）；
 * - 缺失：value 为 null 保持 null，不插值、不 forward fill；
 * - 质量标记：计算 ObservationQuality；
 * - 输出 CuratedDataset（嵌套 Record，可 JSON 序列化）。
 */
export function curate(
  staged: RawObservation[],
  indicatorMap: Record<string, IndicatorRegistryEntry>
): { dataset: CuratedDataset; conflicts: SourceConflictRecord[] } {
  const conflicts: SourceConflictRecord[] = [];

  // 按 indicator 分组，记录每个 (country,year) 的来源候选
  const buckets = new Map<string, RawObservation[]>();
  for (const o of staged) {
    const k = `${o.indicatorId}|${o.countryCode}|${o.referenceYear}`;
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k)!.push(o);
  }

  const dataset: CuratedDataset = {};
  for (const [, obsList] of buckets) {
    const ind = obsList[0];
    const entry = indicatorMap[ind.indicatorId];
    const priority = entry?.sourcePriority ?? [ind.sourceId];

    const withValue = obsList.filter((o) => o.value != null);
    let chosen: RawObservation | null = null;
    if (withValue.length > 0) {
      withValue.sort(
        (a, b) => priority.indexOf(a.sourceId) - priority.indexOf(b.sourceId)
      );
      chosen = withValue[0];
      // 冲突检测
      if (withValue.length >= 2) {
        const vals = withValue.map((o) => o.value as number);
        const min = Math.min(...vals);
        const max = Math.max(...vals);
        const rel = min !== 0 ? (max - min) / Math.abs(min) : max > 0 ? 1 : 0;
        if (rel > 0.05) {
          conflicts.push({
            indicatorId: ind.indicatorId,
            countryCode: ind.countryCode,
            year: ind.referenceYear,
            values: withValue.map((o) => ({
              sourceId: o.sourceId,
              value: o.value as number,
              vintage: o.vintage,
            })),
            selectedSourceId: chosen.sourceId,
            selectionRule: "sourcePriority 最高优先级；不自动平均",
            relativeDifference: Math.round(rel * 1000) / 1000,
          });
        }
      }
    } else {
      // 全部缺失：取任一（标记 missing）
      chosen = obsList[0];
    }

    const status: ObservationStatus = chosen!.value == null ? "missing" : chosen!.observationStatus;
    const point: CuratedPoint = {
      indicatorId: ind.indicatorId,
      countryCode: ind.countryCode,
      year: ind.referenceYear,
      value: chosen!.value,
      status,
      sourceId: chosen!.sourceId,
      vintage: chosen!.vintage,
      quality: computeQuality(chosen!),
      qualityFlags: chosen!.qualityFlags,
    };

    (dataset[point.indicatorId] ||= {});
    (dataset[point.indicatorId][point.countryCode] ||= {});
    dataset[point.indicatorId][point.countryCode][point.year] = point;
  }

  return { dataset, conflicts };
}

/** 从 CuratedDataset 提取单国单指标年份值（缺失返回 null） */
export function getCuratedValue(
  dataset: CuratedDataset,
  indicatorId: string,
  countryCode: string,
  year: number
): CuratedPoint | null {
  return dataset[indicatorId]?.[countryCode]?.[year] ?? null;
}
