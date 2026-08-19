/**
 * Phase 17E: Source Lineage Independence Validator
 * 
 * Prevents double-counting of sources that share upstream providers.
 */

import { IndependenceClass, SourceLineage } from './longHistoryTypes';

interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  independentSourceCount: number;
}

export function validateSourceIndependence(lineages: SourceLineage[]): ValidationResult {
  const result: ValidationResult = {
    valid: true,
    errors: [],
    warnings: [],
    independentSourceCount: 0,
  };

  const seenProducers = new Set<string>();
  const seenOriginals = new Map<string, string>();

  // Detect same-producer masquerading as independent
  for (const l of lineages) {
    if (l.independenceClass === 'INDEPENDENT_PRIMARY' || l.independenceClass === 'INDEPENDENT_DERIVED') {
      const key = l.producerId;
      if (seenProducers.has(key)) {
        result.errors.push(
          `DUPLICATE_PRODUCER: ${l.producerId} claimed as independent but already counted`
        );
        result.valid = false;
      }
      seenProducers.add(key);
      result.independentSourceCount++;
    }

    if (l.independenceClass === 'MIRROR_ONLY') {
      result.warnings.push(
        `MIRROR_NOT_INDEPENDENT: ${l.lineageId} is a mirror of ${l.upstreamSourceIds.join(', ')}`
      );
    }

    if (l.independenceClass === 'SAME_UPSTREAM') {
      const upstream = l.upstreamSourceIds.join(',');
      if (seenOriginals.has(upstream)) {
        result.errors.push(
          `SAME_UPSTREAM_DOUBLE_COUNT: ${l.lineageId} and ${seenOriginals.get(upstream)} share upstream ${upstream}`
        );
        result.valid = false;
      }
      seenOriginals.set(upstream, l.lineageId);
    }

    if (l.doubleCountRisk) {
      result.errors.push(
        `DOUBLE_COUNT_RISK_CONFIRMED: ${l.lineageId} marked as doubleCountRisk=true`
      );
      result.valid = false;
    }
  }

  return result;
}

/**
 * Detect common source confusion patterns:
 * - World Bank + "World Bank data download site" = SAME source
 * - OECD + national statistics office ≠ always independent (OECD may aggregate NSO data)
 * - FRED mirroring BLS/BEA = SAME upstream
 * - Our World in Data displaying UN/WB data = MIRROR, not independent
 * - Same organization, different API endpoint = SAME source
 */
export function detectSourceConfusion(lineages: SourceLineage[]): string[] {
  const findings: string[] = [];

  for (const l of lineages) {
    if (l.derivationType === 'MIRROR' && l.independenceClass !== 'MIRROR_ONLY') {
      findings.push(
        `SUSPECT_INDEPENDENCE: ${l.lineageId} is MIRROR but class=${l.independenceClass}`
      );
    }
    if (l.derivationType === 'AGGREGATOR' && l.independenceClass === 'INDEPENDENT_PRIMARY') {
      findings.push(
        `AGGREGATOR_AS_PRIMARY: ${l.lineageId} is AGGREGATOR claiming INDEPENDENT_PRIMARY`
      );
    }
  }

  return findings;
}
