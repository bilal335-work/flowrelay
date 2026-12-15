export type FilterOperator = "equals" | "not_equals" | "contains" | "exists";

export interface FilterRule {
  field: string;
  operator: FilterOperator;
  value?: string;
}

export interface FieldMapping {
  sourcePath: string;
  targetKey: string;
}

export type MapMode = "MERGE" | "MAPPED_ONLY";

export function parseJsonSafe<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Resolve a dot-separated path (e.g. "customer.email" or "items.0.sku") on an object.
 */
export function getValueByPath(obj: unknown, path: string): unknown {
  if (!path || typeof obj !== "object" || obj === null) {
    return undefined;
  }
  const segments = path.split(".").filter(Boolean);
  let current: unknown = obj;
  for (const segment of segments) {
    if (current === null || typeof current !== "object") {
      return undefined;
    }
    if (Array.isArray(current)) {
      const idx = Number(segment);
      if (!Number.isInteger(idx) || idx < 0 || idx >= current.length) {
        return undefined;
      }
      current = current[idx];
    } else {
      current = (current as Record<string, unknown>)[segment];
    }
  }
  return current;
}

function setNestedKey(target: Record<string, unknown>, dottedKey: string, value: unknown): void {
  const segments = dottedKey.split(".").filter(Boolean);
  if (segments.length === 0) return;

  let cursor: Record<string, unknown> = target;
  for (let i = 0; i < segments.length - 1; i++) {
    const seg = segments[i];
    const next = cursor[seg];
    if (typeof next !== "object" || next === null || Array.isArray(next)) {
      cursor[seg] = {};
    }
    cursor = cursor[seg] as Record<string, unknown>;
  }
  cursor[segments[segments.length - 1]] = value;
}

export function evaluateFilterRules(payload: unknown, rules: FilterRule[]): boolean {
  if (rules.length === 0) return true;

  for (const rule of rules) {
    const actual = getValueByPath(payload, rule.field.trim());
    const expected = rule.value ?? "";

    switch (rule.operator) {
      case "exists": {
        if (actual === undefined || actual === null || actual === "") {
          return false;
        }
        break;
      }
      case "equals": {
        if (actual === undefined || actual === null) return false;
        if (String(actual) !== expected) return false;
        break;
      }
      case "not_equals": {
        if (actual !== undefined && actual !== null && String(actual) === expected) {
          return false;
        }
        break;
      }
      case "contains": {
        if (actual === undefined || actual === null) return false;
        if (!String(actual).includes(expected)) return false;
        break;
      }
      default:
        return false;
    }
  }

  return true;
}

export function applyFieldMappings(
  rawBody: string,
  parsedPayload: unknown,
  mappings: FieldMapping[],
  mode: MapMode = "MERGE"
): string {
  if (mappings.length === 0) {
    return rawBody;
  }

  if (parsedPayload === null || typeof parsedPayload !== "object" || Array.isArray(parsedPayload)) {
    return rawBody;
  }

  const mappedValues: Record<string, unknown> = {};
  for (const mapping of mappings) {
    const source = mapping.sourcePath.trim();
    const target = mapping.targetKey.trim();
    if (!source || !target) continue;
    const extracted = getValueByPath(parsedPayload, source);
    if (extracted !== undefined) {
      setNestedKey(mappedValues, target, extracted);
    }
  }

  if (mode === "MAPPED_ONLY") {
    return JSON.stringify(mappedValues);
  }

  const merged = {
    ...(parsedPayload as Record<string, unknown>),
    ...mappedValues,
  };
  return JSON.stringify(merged);
}

export function parseFilterRules(jsonStr: string): FilterRule[] {
  const parsed = parseJsonSafe<unknown[]>(jsonStr, []);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (item): item is FilterRule =>
      typeof item === "object" &&
      item !== null &&
      typeof (item as FilterRule).field === "string" &&
      typeof (item as FilterRule).operator === "string"
  );
}

export function parseFieldMappings(jsonStr: string): FieldMapping[] {
  const parsed = parseJsonSafe<unknown[]>(jsonStr, []);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (item): item is FieldMapping =>
      typeof item === "object" &&
      item !== null &&
      typeof (item as FieldMapping).sourcePath === "string" &&
      typeof (item as FieldMapping).targetKey === "string"
  );
}

export function parseCustomHeaders(jsonStr: string): Record<string, string> {
  const parsed = parseJsonSafe<Record<string, unknown>>(jsonStr, {});
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return {};
  }
  const clean: Record<string, string> = {};
  for (const [key, val] of Object.entries(parsed)) {
    const trimmedKey = key.trim();
    if (!trimmedKey || typeof val !== "string") continue;
    clean[trimmedKey] = val;
  }
  return clean;
}
