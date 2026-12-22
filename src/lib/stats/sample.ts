import type { Dataset } from "@/lib/data/dataset";
import { AnalysisError } from "./errors";
import { variablesInSpec } from "./spec";
import type { AnalysisSpec, Filter, ResultWarning, SampleInfo } from "./types";
import { requireVariable } from "./variables";

/**
 * The cases an analysis uses.
 *
 * Weighted analyses follow the standard survey workflow: the design is every respondent with a usable
 * weight, and filters and missing values then select a *subset of the design* (R: subset(svydesign(...))).
 * The size of the full design enters the variance through `varianceScale`.
 */
export interface Cases {
  info: SampleInfo;
  n: number;
  /** Dataset row numbers of the cases, ascending. */
  rows: Int32Array;
  /** Weights of the cases, or null when unweighted. */
  weights: Float64Array | null;
  /** Weighted analyses: N / (N - 1), N = respondents in the full design. 1 when unweighted. */
  varianceScale: number;
}

export function passesFilter(filter: Filter, value: number): boolean {
  if (Number.isNaN(value)) return false;
  if (filter.in && !filter.in.includes(value)) return false;
  if (filter.min != null && !(value >= filter.min)) return false;
  if (filter.max != null && !(value <= filter.max)) return false;
  return true;
}

export function selectCases(dataset: Dataset, spec: AnalysisSpec, analysisVariables: string[]): Cases {
  const filters = spec.filters ?? [];
  for (const name of variablesInSpec(spec)) requireVariable(dataset, name);

  const weight = spec.weighted ? dataset.weightFor(variablesInSpec(spec)) : null;
  const total = dataset.n;
  const keep = new Uint8Array(total).fill(1);
  let designSize = total;
  if (weight) {
    designSize = 0;
    for (let i = 0; i < total; i++) {
      const w = weight.values[i];
      if (w > 0 && w < Infinity) designSize++;
      else keep[i] = 0;
    }
  }
  for (const filter of filters) {
    const values = dataset.column(filter.variable);
    for (let i = 0; i < total; i++) if (keep[i] && !passesFilter(filter, values[i])) keep[i] = 0;
  }
  let eligible = 0;
  for (let i = 0; i < total; i++) eligible += keep[i];
  for (const name of new Set(analysisVariables)) {
    const values = dataset.column(name);
    for (let i = 0; i < total; i++) if (Number.isNaN(values[i])) keep[i] = 0;
  }
  let n = 0;
  for (let i = 0; i < total; i++) n += keep[i];

  if (n === 0) {
    if (eligible === 0 && filters.length > 0) {
      throw new AnalysisError("NO_DATA", "No respondents match your filters. Loosen or remove a filter and try again.");
    }
    throw new AnalysisError(
      "NO_DATA",
      analysisVariables.length > 1
        ? "No respondents have an answer on every variable you chose. Some questions were only asked of part of the sample: remove a variable or a filter and try again."
        : "No respondents have an answer on this variable. Remove a filter or choose another variable.",
    );
  }

  const rows = new Int32Array(n);
  for (let i = 0, j = 0; i < total; i++) if (keep[i]) rows[j++] = i;

  const info: SampleInfo = {
    nTotal: total,
    nEligible: eligible,
    nValid: n,
    nMissing: eligible - n,
    weighted: weight !== null,
    weightName: weight?.meta.name ?? null,
    weightLabel: weight?.meta.label ?? null,
  };
  let weights: Float64Array | null = null;
  if (weight) {
    weights = pick(weight.values, rows);
    let sum = 0;
    let squares = 0;
    for (let i = 0; i < n; i++) {
      sum += weights[i];
      squares += weights[i] * weights[i];
    }
    info.effectiveN = (sum * sum) / squares;
  }
  return {
    info,
    n,
    rows,
    weights,
    varianceScale: weight && designSize > 1 ? designSize / (designSize - 1) : 1,
  };
}

export function pick(values: Float64Array, rows: Int32Array): Float64Array {
  const out = new Float64Array(rows.length);
  for (let i = 0; i < rows.length; i++) out[i] = values[rows[i]];
  return out;
}

/** Positions (0..n-1) of the cases in each group. */
export function splitByIndex(index: Int32Array, groups: number): Int32Array[] {
  const sizes = new Int32Array(groups);
  for (let i = 0; i < index.length; i++) sizes[index[i]]++;
  const out = Array.from(sizes, (size) => new Int32Array(size));
  const next = new Int32Array(groups);
  for (let i = 0; i < index.length; i++) out[index[i]][next[index[i]]++] = i;
  return out;
}

export function smallSampleWarning(n: number): ResultWarning[] {
  if (n >= 30) return [];
  return [
    { code: "SMALL_GROUP", message: `Only ${n} ${n === 1 ? "case is" : "cases are"} in this analysis. Results from so few cases are imprecise.` },
  ];
}
