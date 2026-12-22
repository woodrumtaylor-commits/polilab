import { tCritical95, Z_975 } from "./distributions";

export interface Moments {
  n: number;
  /** Sum of weights (n when unweighted). */
  sumW: number;
  mean: number;
  /** Weighted sum of squared deviations from the mean. */
  squares: number;
  /** Standard deviation: sd() unweighted, sqrt(svyvar()) weighted. NaN for a single case. */
  sd: number;
  /** Standard error of the mean. NaN for a single case. */
  se: number;
}

/** Mean, spread and standard error, unweighted (textbook) or weighted (linearization, as svymean). */
export function computeMoments(values: Float64Array, weights: Float64Array | null, varianceScale: number): Moments {
  const n = values.length;
  let sumW = 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const w = weights ? weights[i] : 1;
    sumW += w;
    sum += w * values[i];
  }
  let mean = sum / sumW;
  // One correction pass removes the rounding error of the running sum.
  let drift = 0;
  for (let i = 0; i < n; i++) drift += (weights ? weights[i] : 1) * (values[i] - mean);
  mean += drift / sumW;

  let squares = 0;
  let scores = 0;
  for (let i = 0; i < n; i++) {
    const w = weights ? weights[i] : 1;
    const deviation = values[i] - mean;
    squares += w * deviation * deviation;
    scores += w * w * deviation * deviation;
  }
  if (n < 2) return { n, sumW, mean, squares, sd: NaN, se: NaN };
  const sd = Math.sqrt((squares / sumW) * (n / (n - 1)));
  const se = weights ? Math.sqrt(scores * varianceScale) / sumW : sd / Math.sqrt(n);
  return { n, sumW, mean, squares, sd, se };
}

/** 95% interval for a mean: t-based unweighted, normal-based weighted (R: confint(svymean(...))). */
export function meanInterval(moments: Moments, weighted: boolean): { ciLow: number; ciHigh: number } {
  const half = moments.n < 2 ? NaN : (weighted ? Z_975 : tCritical95(moments.n - 1)) * moments.se;
  return { ciLow: moments.mean - half, ciHigh: moments.mean + half };
}
