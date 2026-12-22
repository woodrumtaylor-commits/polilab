export interface Comparison {
  /** Numbers compared. */
  compared: number;
  /** Largest relative difference (estimates that are zero up to rounding are not counted here). */
  worst: number;
  worstPath: string;
  failures: string[];
}

const RELATIVE = 1e-6;
const ABSOLUTE = 1e-8;

/** Compares every value R reported with the engine's value at the same path. */
export function compareWithR(reference: unknown, actual: unknown): Comparison {
  const result: Comparison = { compared: 0, worst: 0, worstPath: "", failures: [] };
  visit(reference, actual, "", "", result);
  return result;
}

function visit(expected: unknown, actual: unknown, path: string, key: string, result: Comparison): void {
  if (expected === "NA" || expected === "NaN" || expected === "Inf") {
    const matches = expected === "Inf" ? actual === Infinity : Number.isNaN(actual);
    if (!matches) result.failures.push(`${path}: R gives ${expected}, engine gives ${String(actual)}`);
    return;
  }
  if (typeof expected === "number") {
    result.compared++;
    if (typeof actual !== "number") {
      result.failures.push(`${path}: R gives ${expected}, engine gives ${String(actual)}`);
      return;
    }
    const difference = Math.abs(actual - expected);
    const relative = expected === 0 ? (difference === 0 ? 0 : Infinity) : difference / Math.abs(expected);
    const nearZero = difference <= ABSOLUTE && Math.abs(expected) < 1e-2;
    let ok: boolean;
    const isP = key === "p" || key === "fP";
    if (isP) ok = expected < 1e-6 ? relative <= 0.01 : difference <= 1e-6;
    else ok = relative <= RELATIVE || nearZero;
    if (!ok) result.failures.push(`${path}: R gives ${expected}, engine gives ${actual} (relative difference ${relative.toExponential(1)})`);
    // Rounding noise around a true zero has no meaningful relative size; p-values always count.
    const noise = !isP && Math.abs(expected) < 1e-6 && difference <= ABSOLUTE;
    const counted = Number.isFinite(relative) && !noise ? relative : 0;
    if (counted > result.worst) {
      result.worst = counted;
      result.worstPath = path;
    }
    return;
  }
  if (expected === null || typeof expected !== "object") {
    if (expected !== (actual ?? null)) result.failures.push(`${path}: R gives ${String(expected)}, engine gives ${String(actual)}`);
    return;
  }
  if (Array.isArray(expected) && (!Array.isArray(actual) || actual.length !== expected.length)) {
    result.failures.push(`${path}: R has ${expected.length} entries, engine has ${Array.isArray(actual) ? actual.length : "none"}`);
    return;
  }
  for (const [name, value] of Object.entries(expected)) {
    visit(value, (actual as Record<string, unknown> | undefined)?.[name], path ? `${path}.${name}` : name, name, result);
  }
}
