/**
 * Phase 17E: Long-History Capability Matrix Types
 * 
 * Defines the data model for 24-series long-history audit records.
 */

/** Country codes for the current pilot scope */
export type PilotCountry = 'CHN' | 'USA' | 'JPN' | 'IND';

/** Metric keys for the 6 indicators */
export type PilotMetric =
  | 'gdpPerCapita'
  | 'lifeExpectancy'
  | 'infantMortality'
  | 'fertilityRate'
  | 'industryShare'
  | 'gdpGrowth';

/** Independence classification for source lineage */
export type IndependenceClass =
  | 'INDEPENDENT_PRIMARY'
  | 'INDEPENDENT_DERIVED'
  | 'PARTIALLY_INDEPENDENT'
  | 'SAME_UPSTREAM'
  | 'MIRROR_ONLY'
  | 'UNKNOWN';

/** Long-history eligibility verdict */
export type LongHistoryEligibility =
  | 'LONG_HISTORY_READY'
  | 'LONG_HISTORY_READY_WITH_BREAKS'
  | 'PILOT_ONLY'
  | 'SECOND_SOURCE_LIMITED'
  | 'CURRENT_VINTAGE_ONLY'
  | 'NOT_COMPARABLE_ACROSS_FULL_PERIOD'
  | 'BLOCKED_BY_NETWORK'
  | 'BLOCKED_BY_LICENSE'
  | 'BLOCKED_BY_METADATA'
  | 'REJECTED_BY_SEMANTIC_INCOMPATIBILITY';

/** Source lineage record */
export interface SourceLineage {
  lineageId: string;
  producerId: string;
  publisherId: string;
  derivationType: 'ORIGINAL_PRODUCER' | 'AGGREGATOR' | 'MIRROR' | 'DERIVATIVE_PROCESSOR' | 'INDEPENDENT_VERIFIER';
  upstreamSourceIds: string[];
  independenceClass: IndependenceClass;
  independenceRationale: string;
  doubleCountRisk: boolean;
}

/** Single country-series capability record */
export interface CountrySeriesCapability {
  countryCode: PilotCountry;
  earliestYear: number;
  latestYear: number;
  observedCount: number;
  missingYears: number[];
  contiguousFrom: number;
  contiguousSegments: { start: number; end: number }[];
}

/** Full capability record for one metric across all countries */
export interface MetricCapabilityRecord {
  metricKey: PilotMetric;
  seriesCode: string;
  currentSource: string;
  originalProducer: string;
  unit: string;
  frequency: 'annual';
  license: string;
  countries: Record<PilotCountry, CountrySeriesCapability>;
  longHistoryEligibility: LongHistoryEligibility;
  comparableFromYear: number;
  knownBreaks: string[];
  candidateSecondSources: string[];
  independentSecondSourceCount: number;
  mirrorSourceCount: number;
  comparabilityRisk: 'LOW' | 'MEDIUM' | 'HIGH';
  limitations?: string[];
  note?: string;
}

/** Full capability matrix */
export interface LongHistoryCapabilityMatrix {
  schemaVersion: string;
  generatedAt: string;
  phase: string;
  scope: {
    countries: PilotCountry[];
    metrics: PilotMetric[];
    totalSeries: number;
  };
  primarySource: SourceLineage & {
    accessMethod: string;
    apiBaseUrl: string;
    vintageQueried: string;
  };
  series: MetricCapabilityRecord[];
  summary: {
    longHistoryReadyCount: number;
    longHistoryReadyWithBreaksCount: number;
    notComparableCount: number;
    selectedPilotMetrics: PilotMetric[];
    pilotRationale: string;
  };
  revisionPolicy: string;
  vintageAvailability: string;
  networkStatus: string;
}

/** Data point with break and quality metadata */
export interface LongHistoryDataPoint {
  year: number;
  value: number;
  status: 'observed' | 'estimated' | 'modeled';
  countryCode: PilotCountry;
  metricKey: PilotMetric;
  sourceBinding: string;
  vintage: string;
  breakIds: string[];
  comparabilityClass: 'FULLY_COMPARABLE' | 'PARTIALLY_COMPARABLE' | 'NOT_COMPARABLE';
  qualityFlags: string[];
}

/** Break record */
export interface SeriesBreak {
  breakId: string;
  breakType: 'METHODOLOGY' | 'DEFINITION' | 'GEOGRAPHIC' | 'SOURCE' | 'UNIT' | 'ESTIMATION' | 'REVISION_REGIME';
  year: number;
  description: string;
  countriesAffected: PilotCountry[];
}

/** Long-history pilot dataset */
export interface LongHistoryPilotDataset {
  schemaVersion: string;
  generatedAt: string;
  phase: string;
  metrics: PilotMetric[];
  countries: PilotCountry[];
  data: LongHistoryDataPoint[];
  breaks: SeriesBreak[];
  provenance: {
    primarySourceId: string;
    vintage: string;
    retrievedAt: string;
    dataHash: string;
    metadataHash: string;
  };
  totals: {
    observedPoints: number;
    estimatedPoints: number;
    modeledPoints: number;
    missingByCountry: Record<PilotCountry, number[]>;
  };
}
