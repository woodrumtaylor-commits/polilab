import type { Dataset } from "@/lib/data/dataset";
import { Z_975 } from "./distributions";
import { computeMoments, meanInterval } from "./moments";
import { pick, selectCases, smallSampleWarning, type Cases } from "./sample";
import type { Category, DescribeResult, DescribeSpec, FrequencyRow, HistogramBin, NumericSummary } from "./types";
import {
  codeCategories,
  distinctValues,
  emptyCategoryWarning,
  MAX_INTERVAL_CATEGORIES,
  requireVariable,
  varRef,
  type Coded,
} from "./variables";

export function runDescribe(dataset: Dataset, spec: DescribeSpec): DescribeResult {
  const variable = requireVariable(dataset, spec.variable);
  const cases = selectCases(dataset, spec, [spec.variable]);
  const values = pick(dataset.column(spec.variable), cases.rows);
  const result: DescribeResult = {
    kind: "describe",
    spec,
    variable: varRef(variable),
    sample: cases.info,
    warnings: smallSampleWarning(cases.n),
  };

  if (variable.level !== "interval") {
    const coded = codeCategories(variable, values);
    result.warnings.push(...emptyCategoryWarning(variable, coded.empty));
    if (coded.categories.length > 25) {
      result.warnings.push({
        code: "MANY_CATEGORIES",
        message: `"${variable.label}" has ${coded.categories.length} categories, so this table is long.`,
      });
    }
    result.frequencies = frequencyTable(coded, cases, variable.level === "ordinal");
    result.mode = modes(result.frequencies);
    if (variable.level === "ordinal") {
      const middle = result.frequencies.find((row) => row.cumulativePercent! >= 50 - 1e-9)!;
      result.median = toCategory(middle);
    }
    return result;
  }

  const distinct = distinctValues(values, MAX_INTERVAL_CATEGORIES);
  if (distinct) {
    result.frequencies = frequencyTable(codeCategories(variable, values), cases, true);
    result.mode = modes(result.frequencies);
  }
  result.summary = summarize(values, cases);
  result.histogram = histogram(values, cases.weights, distinct);
  return result;
}

function frequencyTable(coded: Coded, cases: Cases, cumulative: boolean): FrequencyRow[] {
  const k = coded.categories.length;
  const { n, weights, varianceScale } = cases;
  const counts = new Float64Array(k);
  const sums = new Float64Array(k);
  const squares = new Float64Array(k);
  let total = 0;
  let totalSquares = 0;
  for (let i = 0; i < n; i++) {
    const w = weights ? weights[i] : 1;
    const j = coded.index[i];
    counts[j]++;
    sums[j] += w;
    squares[j] += w * w;
    total += w;
    totalSquares += w * w;
  }
  let running = 0;
  return coded.categories.map((category, j) => {
    const p = sums[j] / total;
    // Weighted: linearization variance of a proportion, sum of [w (x - p) / sum w]^2.
    const variance = weights
      ? (varianceScale * (squares[j] * (1 - p) * (1 - p) + (totalSquares - squares[j]) * p * p)) / (total * total)
      : (p * (1 - p)) / n;
    const se = k === 1 ? 0 : Math.sqrt(Math.max(0, variance));
    running += sums[j];
    const row: FrequencyRow = {
      ...category,
      n: counts[j],
      percent: 100 * p,
      se: 100 * se,
      ciLow: Math.max(0, 100 * (p - Z_975 * se)),
      ciHigh: Math.min(100, 100 * (p + Z_975 * se)),
    };
    if (cumulative) row.cumulativePercent = j === k - 1 ? 100 : (100 * running) / total;
    return row;
  });
}

const toCategory = ({ code, label, tone }: FrequencyRow): Category => (tone ? { code, label, tone } : { code, label });

function modes(rows: FrequencyRow[]): Category[] {
  const highest = Math.max(...rows.map((row) => row.percent));
  return rows.filter((row) => row.percent >= highest - 1e-9).map(toCategory);
}

function summarize(values: Float64Array, cases: Cases): NumericSummary {
  const moments = computeMoments(values, cases.weights, cases.varianceScale);
  const quartiles = cases.weights ? weightedQuantiles(values, cases.weights) : unweightedQuantiles(values);
  return {
    n: moments.n,
    mean: moments.mean,
    se: moments.se,
    ...meanInterval(moments, cases.weights !== null),
    sd: moments.sd,
    ...quartiles,
  };
}

type Quartiles = Pick<NumericSummary, "min" | "q1" | "median" | "q3" | "max">;

/** R's quantile() with its default definition (type 7). */
function unweightedQuantiles(values: Float64Array): Quartiles {
  const sorted = Float64Array.from(values).sort();
  const at = (p: number) => {
    const h = (sorted.length - 1) * p;
    const low = Math.floor(h);
    const high = Math.min(low + 1, sorted.length - 1);
    return sorted[low] + (h - low) * (sorted[high] - sorted[low]);
  };
  return { min: sorted[0], q1: at(0.25), median: at(0.5), q3: at(0.75), max: sorted[sorted.length - 1] };
}

/** svyquantile()'s default rule ("math"): the smallest value whose cumulative weight reaches p. */
function weightedQuantiles(values: Float64Array, weights: Float64Array): Quartiles {
  const order = Int32Array.from(values, (_, i) => i).sort((a, b) => values[a] - values[b]);
  let total = 0;
  for (let i = 0; i < order.length; i++) total += weights[order[i]];
  const found = [NaN, NaN, NaN];
  const targets = [0.25, 0.5, 0.75];
  let next = 0;
  let cumulative = 0;
  for (let i = 0; i < order.length && next < 3; i++) {
    cumulative += weights[order[i]];
    while (next < 3 && cumulative >= targets[next] * total) found[next++] = values[order[i]];
  }
  const max = values[order[order.length - 1]];
  while (next < 3) found[next++] = max;
  return { min: values[order[0]], q1: found[0], median: found[1], q3: found[2], max };
}

const greatestCommonDivisor = (a: number, b: number): number => (b === 0 ? a : greatestCommonDivisor(b, a % b));

function histogram(values: Float64Array, weights: Float64Array | null, distinct: number[] | null): HistogramBin[] {
  let min = Infinity;
  let max = -Infinity;
  let integers = true;
  for (let i = 0; i < values.length; i++) {
    if (values[i] < min) min = values[i];
    if (values[i] > max) max = values[i];
    if (integers && !Number.isInteger(values[i])) integers = false;
  }

  let start: number;
  let width: number;
  let bins: number;
  const spacing = integers && distinct ? distinct.slice(1).reduce((g, v, i) => greatestCommonDivisor(g, v - distinct[i]), 0) || 1 : 0;
  if (spacing > 0 && (max - min) / spacing < MAX_INTERVAL_CATEGORIES) {
    // One bar per value, centred on it.
    width = spacing;
    start = min - width / 2;
    bins = Math.round((max - min) / width) + 1;
  } else if (max === min) {
    width = 1;
    start = min - 0.5;
    bins = 1;
  } else {
    width = niceWidth((max - min) / 20, integers);
    start = Math.floor(min / width + 1e-9) * width;
    bins = Math.max(1, Math.ceil((max - start) / width - 1e-9));
    while (bins > 20) {
      width = niceWidth(width * 1.01, integers);
      start = Math.floor(min / width + 1e-9) * width;
      bins = Math.max(1, Math.ceil((max - start) / width - 1e-9));
    }
  }

  const edge = (i: number) => Number((start + i * width).toPrecision(12));
  const counts = new Float64Array(bins);
  const sums = new Float64Array(bins);
  let total = 0;
  for (let i = 0; i < values.length; i++) {
    let bin = Math.min(bins - 1, Math.max(0, Math.floor((values[i] - start) / width)));
    // Guard against rounding right at an edge.
    if (bin > 0 && values[i] < edge(bin)) bin--;
    else if (bin < bins - 1 && values[i] >= edge(bin + 1)) bin++;
    const w = weights ? weights[i] : 1;
    counts[bin]++;
    sums[bin] += w;
    total += w;
  }
  return Array.from(counts, (n, i) => ({ x0: edge(i), x1: edge(i + 1), n, percent: (100 * sums[i]) / total }));
}

/** Smallest "round" bin width (1, 2, 2.5 or 5 times a power of ten) that is at least `minimum`. */
function niceWidth(minimum: number, integers: boolean): number {
  if (integers && minimum <= 1) return 1;
  const power = 10 ** Math.floor(Math.log10(minimum));
  for (const step of [1, 2, 2.5, 5, 10]) {
    const width = Number((step * power).toPrecision(12));
    if (width >= minimum * (1 - 1e-12) && (!integers || Number.isInteger(width))) return width;
  }
  return 10 * power;
}
