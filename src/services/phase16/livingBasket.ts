/**
 * Phase 16 living-basket schema loader + minimal structural validator.
 * No external JSON-Schema dependency; enums mirror living-basket-schema.json.
 */
import { readFileSync } from "fs";
import { join } from "path";
import {
  BASKET_TYPES,
  COMPARABILITY_STATUSES,
  DATA_TYPES,
  PHASE16_COUNTRIES,
  type BasketType,
  type ComparabilityStatus,
  type DataType,
  type LivingBasketRecord,
} from "./phase16Types";

function schemaPath(): string {
  return join(process.cwd(), "data/phase16/schemas/living-basket-schema.json");
}

export function loadLivingBasketSchema(): Record<string, unknown> {
  return JSON.parse(readFileSync(schemaPath(), "utf8")) as Record<string, unknown>;
}

/** Verify the on-disk schema file declares the expected enums. */
export function validateLivingBasketSchemaFile(): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const schema = loadLivingBasketSchema();
  const props = (schema["properties"] as Record<string, { enum?: string[] }>) ?? {};
  const check = (field: string, allowed: readonly string[]) => {
    const node = props[field];
    if (!node || !Array.isArray(node.enum)) {
      errors.push(`schema.${field} missing enum`);
      return;
    }
    for (const v of node.enum) {
      if (!allowed.includes(v)) errors.push(`schema.${field} contains unexpected value "${v}"`);
    }
  };
  check("basketType", BASKET_TYPES);
  check("dataType", DATA_TYPES);
  check("comparabilityStatus", COMPARABILITY_STATUSES);
  return { ok: errors.length === 0, errors };
}

export function validateLivingBasketRecord(rec: LivingBasketRecord): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!rec.basketId) errors.push("missing basketId");
  if (!BASKET_TYPES.includes(rec.basketType as BasketType)) {
    errors.push(`invalid basketType "${rec.basketType}"`);
  }
  if (!PHASE16_COUNTRIES.includes(rec.country)) {
    errors.push(`invalid country "${rec.country}"`);
  }
  if (!Array.isArray(rec.items) || rec.items.length === 0) {
    errors.push("items must be a non-empty array");
  }
  if (!DATA_TYPES.includes(rec.dataType as DataType)) {
    errors.push(`invalid dataType "${rec.dataType}"`);
  }
  if (!COMPARABILITY_STATUSES.includes(rec.comparabilityStatus as ComparabilityStatus)) {
    errors.push(`invalid comparabilityStatus "${rec.comparabilityStatus}"`);
  }
  if (rec.comparabilityStatus !== "fullyComparable" && !rec.methodologyWarning) {
    errors.push("methodologyWarning required when comparabilityStatus != fullyComparable");
  }
  if (!rec.sourceId) errors.push("missing sourceId");
  if (!rec.nutritionConstraint || typeof rec.nutritionConstraint.minKcalPerDay !== "number") {
    errors.push("nutritionConstraint.minKcalPerDay required");
  }
  return { ok: errors.length === 0, errors };
}

/** A record is rejected if its sourceId is not declared in the source registry. */
export function assertSourceDeclared(rec: LivingBasketRecord, knownIds: Set<string>): boolean {
  return knownIds.has(rec.sourceId);
}
