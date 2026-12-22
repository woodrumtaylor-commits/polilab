import type { Dataset } from "@/lib/data/dataset";
import { requireDifferent } from "./crosstab";
import { tTwoSidedP } from "./distributions";
import { AnalysisError } from "./errors";
import { computeMoments } from "./moments";
import { pick, selectCases, smallSampleWarning, type Cases } from "./sample";
import type { CorrelationResult, CorrelationSpec, ScatterPoints } from "./types";
import { distinctValues, requireNumeric, requireVariable, varRef } from "./variables";

const MAX_RAW_POINTS = 2000;
const MAX_CELL_VALUES = 30;
const SAMPLE_POINTS = 1500;

export function runCorrelation(dataset: Dataset, spec: CorrelationSpec): CorrelationResult {
  const xVariable = requireVariable(dataset, spec.x);
  const yVariable = requireVariable(dataset, spec.y);
  requireDifferent([spec.x, spec.y]);

  const cases = selectCases(dataset, spec, [spec.x, spec.y]);
  const { n, weights, varianceScale } = cases;
  const x = pick(dataset.column(spec.x), cases.rows);
  const y = pick(dataset.column(spec.y), cases.rows);
  const advice = "Use a crosstab, or compare means across its categories.";
  const warnings = [
    ...requireNumeric(xVariable, x, advice),
    ...requireNumeric(yVariable, y, advice),
    ...smallSampleWarning(n),
  ];
  if (n < 3) {
    throw new AnalysisError("NO_DATA", `Only ${n} ${n === 1 ? "case has" : "cases have"} both values. A correlation needs at least 3. Loosen your filters.`);
  }
  for (const [variable, values] of [[xVariable, x], [yVariable, y]] as const) {
    if (distinctValues(values, 1)) {
      throw new AnalysisError(
        "CONSTANT",
        `Every case in this analysis has the same value on "${variable.label}", so it cannot be correlated with anything. Check your filters or choose another variable.`,
      );
    }
  }

  const mx = computeMoments(x, weights, varianceScale);
  const my = computeMoments(y, weights, varianceScale);
  let cross = 0;
  for (let i = 0; i < n; i++) cross += (weights ? weights[i] : 1) * (x[i] - mx.mean) * (y[i] - my.mean);
  const r = Math.max(-1, Math.min(1, cross / Math.sqrt(mx.squares * my.squares)));
  const slope = cross / mx.squares;
  const intercept = my.mean - slope * mx.mean;

  // Standard error of the slope: classical, or linearization as in svyglm.
  let squares = 0;
  let scores = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx.mean;
    const residual = y[i] - my.mean - slope * dx;
    const w = weights ? weights[i] : 1;
    squares += residual * residual;
    scores += (w * dx * residual) ** 2;
  }
  const df = n - 2;
  const slopeSe = weights ? Math.sqrt(varianceScale * scores) / mx.squares : Math.sqrt(squares / df / mx.squares);
  const statistic = slope / slopeSe;

  return {
    kind: "correlation",
    spec,
    x: varRef(xVariable),
    y: varRef(yVariable),
    r,
    r2: r * r,
    test: { statistic, df, p: tTwoSidedP(statistic, df) },
    line: { intercept, slope, slopeSe },
    points: scatterPoints(dataset, cases, x, y),
    sample: cases.info,
    warnings,
  };
}

function scatterPoints(dataset: Dataset, cases: Cases, x: Float64Array, y: Float64Array): ScatterPoints {
  const { n, weights, rows } = cases;
  if (n <= MAX_RAW_POINTS) {
    const points: ScatterPoints = { mode: "raw", x: Array.from(x), y: Array.from(y) };
    const labels = dataset.meta.rowLabels;
    if (labels) points.labels = Array.from(rows, (row) => labels[row]);
    return points;
  }
  const xValues = distinctValues(x, MAX_CELL_VALUES);
  const yValues = distinctValues(y, MAX_CELL_VALUES);
  if (xValues && yValues) {
    const xAt = new Map(xValues.map((value, i) => [value, i]));
    const yAt = new Map(yValues.map((value, i) => [value, i]));
    const counts = new Float64Array(xValues.length * yValues.length);
    const sums = new Float64Array(counts.length);
    let total = 0;
    for (let i = 0; i < n; i++) {
      const cell = xAt.get(x[i])! * yValues.length + yAt.get(y[i])!;
      const w = weights ? weights[i] : 1;
      counts[cell]++;
      sums[cell] += w;
      total += w;
    }
    const cells = [];
    for (let i = 0; i < xValues.length; i++) {
      for (let j = 0; j < yValues.length; j++) {
        const cell = i * yValues.length + j;
        if (counts[cell] > 0) {
          cells.push({ x: xValues[i], y: yValues[j], n: counts[cell], percent: (100 * sums[cell]) / total });
        }
      }
    }
    return { mode: "cells", cells };
  }

  // Fixed-seed simple random sample without replacement (selection sampling keeps row order).
  const sampleX: number[] = [];
  const sampleY: number[] = [];
  let state = 20241105;
  for (let i = 0; i < n && sampleX.length < SAMPLE_POINTS; i++) {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const uniform = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    if (uniform * (n - i) < SAMPLE_POINTS - sampleX.length) {
      sampleX.push(x[i]);
      sampleY.push(y[i]);
    }
  }
  return { mode: "sample", x: sampleX, y: sampleY, sampledFrom: n };
}
