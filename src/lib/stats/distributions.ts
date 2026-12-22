/**
 * Distribution functions used for p-values and confidence intervals.
 *
 * Tail probabilities are computed directly (never as 1 - CDF), so very small p-values keep their
 * relative accuracy. Checked against R's pt, pf, pchisq, pnorm and qt in tests/r-parity.
 */

/** 97.5th percentile of the standard normal: the multiplier for a 95% interval. */
export const Z_975 = 1.959963984540054;

const LANCZOS = [
  0.99999999999999709182, 57.156235665862923517, -59.597960355475491248, 14.136097974741747174,
  -0.49191381609762019978, 0.33994649984811888699e-4, 0.46523628927048575665e-4, -0.98374475304879564677e-4,
  0.15808870322491248884e-3, -0.21026444172410488319e-3, 0.2174396181152126432e-3, -0.16431810653676389022e-3,
  0.84418223983852743293e-4, -0.2619083840158140867e-4, 0.36899182659531624704e-5,
];

/** Natural log of the gamma function, x > 0. */
export function logGamma(x: number): number {
  if (x >= 10) return (x - 0.5) * Math.log(x) - x + LOG_SQRT_2PI + stirlingCorrection(x);
  let sum = LANCZOS[0];
  for (let j = 1; j < LANCZOS.length; j++) sum += LANCZOS[j] / (x + j);
  const t = x + 5.2421875;
  return (x + 0.5) * Math.log(t) - t + Math.log((2.5066282746310005 * sum) / x);
}

const LOG_SQRT_2PI = 0.918938533204672741780329736406;

/** logGamma(x) minus the leading terms of Stirling's formula, for x >= 10. */
function stirlingCorrection(x: number): number {
  const y = 1 / (x * x);
  return (
    (1 / 12 - y * (1 / 360 - y * (1 / 1260 - y * (1 / 1680 - y * (1 / 1188 - y * (691 / 360360 - y / 156)))))) / x
  );
}

/** log B(a, b), arranged so that large arguments do not cancel. */
function logBeta(a: number, b: number): number {
  const p = Math.min(a, b);
  const q = Math.max(a, b);
  if (p >= 10) {
    const correction = stirlingCorrection(p) + stirlingCorrection(q) - stirlingCorrection(p + q);
    return (
      -0.5 * Math.log(q) + LOG_SQRT_2PI + correction + (p - 0.5) * Math.log(p / (p + q)) + q * Math.log1p(-p / (p + q))
    );
  }
  if (q >= 10) {
    const correction = stirlingCorrection(q) - stirlingCorrection(p + q);
    return logGamma(p) + correction + p - p * Math.log(p + q) + (q - 0.5) * Math.log1p(-p / (p + q));
  }
  return logGamma(p) + logGamma(q) - logGamma(p + q);
}

const TINY = 1e-300;

/** Continued fraction for the incomplete beta function (modified Lentz). */
function betaContinuedFraction(a: number, b: number, x: number): number {
  let c = 1;
  let d = 1 - ((a + b) * x) / (a + 1);
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 100000; m++) {
    const m2 = 2 * m;
    let term = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
    d = 1 + term * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + term / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    h *= d * c;
    term = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
    d = 1 + term * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + term / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < 1e-15) break;
  }
  return h;
}

/**
 * Regularized incomplete beta I_x(a, b) where x = 1 / (1 + ratio).
 * Taking the odds (1 - x) / x instead of x keeps full accuracy when x is close to 0 or 1.
 */
function incompleteBetaFromOdds(a: number, b: number, ratio: number): number {
  if (ratio <= 0) return 1;
  if (ratio === Infinity) return 0;
  const x = 1 / (1 + ratio);
  const y = ratio / (1 + ratio);
  const logX = -Math.log1p(ratio);
  const logY = -Math.log1p(1 / ratio);
  const front = Math.exp(a * logX + b * logY - logBeta(a, b));
  if (x < (a + 1) / (a + b + 2)) return (front * betaContinuedFraction(a, b, x)) / a;
  return 1 - (front * betaContinuedFraction(b, a, y)) / b;
}

/** Upper regularized incomplete gamma function Q(a, x). */
function gammaUpper(a: number, x: number): number {
  if (x <= 0) return 1;
  if (x === Infinity) return 0;
  const front = Math.exp(a * Math.log(x) - x - logGamma(a));
  if (x < a + 1) {
    let term = 1 / a;
    let sum = term;
    for (let n = 1; n < 100000; n++) {
      term *= x / (a + n);
      sum += term;
      if (term < sum * 1e-16) break;
    }
    return 1 - front * sum;
  }
  let b = x + 1 - a;
  let c = 1 / TINY;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 100000; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < TINY) d = TINY;
    c = b + an / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < 1e-15) break;
  }
  return front * h;
}

/** Two-sided p-value of a z statistic: 2 * pnorm(-|z|). */
export function normalTwoSidedP(z: number): number {
  if (Number.isNaN(z)) return NaN;
  return gammaUpper(0.5, (z * z) / 2);
}

/** Two-sided p-value of a t statistic: 2 * pt(-|t|, df). */
export function tTwoSidedP(t: number, df: number): number {
  if (Number.isNaN(t) || !(df > 0)) return NaN;
  if (df === Infinity) return normalTwoSidedP(t);
  return incompleteBetaFromOdds(df / 2, 0.5, (t * t) / df);
}

/** Upper tail of the F distribution: pf(f, df1, df2, lower.tail = FALSE). */
export function fUpperP(f: number, df1: number, df2: number): number {
  if (Number.isNaN(f) || !(df1 > 0) || !(df2 > 0)) return NaN;
  if (f <= 0) return 1;
  return incompleteBetaFromOdds(df2 / 2, df1 / 2, (df1 * f) / df2);
}

/** Upper tail of the chi-square distribution: pchisq(x, df, lower.tail = FALSE). */
export function chiSquareUpperP(x: number, df: number): number {
  if (Number.isNaN(x) || !(df > 0)) return NaN;
  return gammaUpper(df / 2, x / 2);
}

function logTDensity(t: number, df: number): number {
  return -0.5 * Math.log(df) - logBeta(df / 2, 0.5) - ((df + 1) / 2) * Math.log1p((t * t) / df);
}

/** Quantile of the t distribution: qt(p, df). */
export function tQuantile(p: number, df: number): number {
  if (!(p > 0 && p < 1) || !(df > 0)) return NaN;
  if (p === 0.5) return 0;
  const twoSided = 2 * Math.min(p, 1 - p);
  const sign = p < 0.5 ? -1 : 1;

  // Bracket the root of tTwoSidedP(t) = twoSided, then Newton steps on the log scale inside the bracket.
  let low = 0;
  let high = 2;
  while (tTwoSidedP(high, df) > twoSided) {
    low = high;
    high *= 2;
    if (high > 1e300) return sign * Infinity;
  }
  let t = (low + high) / 2;
  const target = Math.log(twoSided);
  for (let i = 0; i < 200; i++) {
    const tail = tTwoSidedP(t, df);
    const gap = Math.log(tail) - target;
    if (gap > 0) low = t;
    else high = t;
    let next = t + (gap * tail) / (2 * Math.exp(logTDensity(t, df)));
    if (!(next > low && next < high)) next = (low + high) / 2;
    if (Math.abs(next - t) <= 1e-15 * Math.abs(next)) return sign * next;
    t = next;
  }
  return sign * t;
}

let cachedDf = NaN;
let cachedCritical = NaN;

/** Multiplier for a 95% t interval: qt(0.975, df). */
export function tCritical95(df: number): number {
  if (df !== cachedDf) {
    cachedCritical = tQuantile(0.975, df);
    cachedDf = df;
  }
  return cachedCritical;
}
