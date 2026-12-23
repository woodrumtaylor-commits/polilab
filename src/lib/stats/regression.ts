import type { Dataset } from "@/lib/data/dataset";
import type { VariableMeta } from "@/lib/data/types";
import { fUpperP, normalTwoSidedP, tCritical95, tTwoSidedP, Z_975 } from "./distributions";
import { AnalysisError } from "./errors";
import { cholesky, invertCholesky, sandwich, solveCholesky, symmetrize } from "./linalg";
import { computeMoments } from "./moments";
import { pick, selectCases, smallSampleWarning, type Cases } from "./sample";
import type {
  Category,
  Coefficient,
  PredictedChange,
  RegressionFit,
  RegressionResult,
  RegressionSpec,
  ResultWarning,
} from "./types";
import {
  codeCategories,
  distinctValues,
  emptyCategoryWarning,
  isBinary01,
  requireNumeric,
  requireVariable,
  smallGroupWarning,
  valueLabel,
  varRef,
} from "./variables";

const MAX_COLUMNS = 120;
/** A column with less than this share of its variation left after the other columns is collinear. */
const COLLINEARITY_TOLERANCE = 1e-10;
// glm.control() defaults, so that logit estimates stop at the same iteration as R.
const MAX_ITERATIONS = 25;
const DEVIANCE_TOLERANCE = 1e-8;

/** One column of the design matrix. Numeric columns are standardized internally: x = mean + sd * z. */
interface Column {
  term: string;
  label: string;
  predictor: number;
  variable: string | null;
  category?: Category;
  reference?: Category;
  mean: number;
  sd: number;
  min: number;
  max: number;
}

/**
 * The design matrix in compressed form. Each case has at most one non-zero entry per predictor
 * (plus the intercept), so cross-products cost (predictors)² per case however many dummies there are.
 */
interface Design {
  n: number;
  columns: Column[];
  /** Per predictor: the standardized values (numeric), or null for a set of dummies. */
  numeric: (Float64Array | null)[];
  /** Per predictor: the column each case has its entry in; -1 for the reference category. */
  position: Int32Array[];
}

export function runRegression(dataset: Dataset, spec: RegressionSpec): RegressionResult {
  const outcome = requireVariable(dataset, spec.outcome);
  if (spec.predictors.length === 0) {
    throw new AnalysisError("INVALID_SPEC", "Add at least one predictor (independent variable).");
  }
  const names = spec.predictors.map((predictor) => predictor.variable);
  if (names.includes(spec.outcome)) {
    throw new AnalysisError("INVALID_SPEC", `"${outcome.label}" is the outcome, so it cannot also be a predictor. Remove it from the predictors.`);
  }
  const repeated = names.find((name, i) => names.indexOf(name) !== i);
  if (repeated) {
    const label = requireVariable(dataset, repeated).label;
    throw new AnalysisError("INVALID_SPEC", `"${label}" is in the list of predictors twice. Remove one of them.`);
  }

  const cases = selectCases(dataset, spec, [spec.outcome, ...names]);
  const rawOutcome = pick(dataset.column(spec.outcome), cases.rows);
  const warnings: ResultWarning[] = [...smallSampleWarning(cases.n)];

  let y = rawOutcome;
  let event: RegressionResult["event"];
  if (spec.model === "logit") {
    const codes = eventCodes(spec, outcome, rawOutcome);
    y = Float64Array.from(rawOutcome, (value) => (codes.includes(value) ? 1 : 0));
    event = { codes, label: codes.map((code) => valueLabel(outcome, code)).join(" or ") };
    const events = y.reduce((sum, value) => sum + value, 0);
    if (events === 0 || events === cases.n) {
      throw new AnalysisError(
        "CONSTANT",
        events === 0
          ? `No case in this analysis has the outcome "${event.label}", so there is nothing to predict. Check your filters or the outcome you chose.`
          : `Every case in this analysis has the outcome "${event.label}", so there is nothing to predict. Check your filters or the outcome you chose.`,
      );
    }
  } else {
    warnings.push(
      ...requireNumeric(outcome, rawOutcome, "Use a logistic regression and choose which category to predict."),
    );
    if (distinctValues(rawOutcome, 1)) {
      throw new AnalysisError(
        "CONSTANT",
        `Every case in this analysis has the same value on "${outcome.label}", so there is nothing to predict. Check your filters or choose another outcome.`,
      );
    }
  }

  const design = buildDesign(dataset, spec, cases, warnings);
  const p = design.columns.length;
  if (cases.n <= p) {
    throw new AnalysisError(
      "NO_DATA",
      `Only ${cases.n} cases are left for a model with ${p} coefficients. Use fewer predictors or loosen your filters.`,
    );
  }

  // Weights rescaled to average 1, as svyglm does.
  const weights = new Float64Array(cases.n).fill(1);
  if (cases.weights) {
    let sum = 0;
    for (let i = 0; i < cases.n; i++) sum += cases.weights[i];
    for (let i = 0; i < cases.n; i++) weights[i] = (cases.weights[i] * cases.n) / sum;
  }

  const fitted = spec.model === "logit" ? fitLogit(design, y, weights, cases) : fitOls(design, y, weights, cases);
  warnings.push(...fitted.warnings);

  const weighted = cases.weights !== null;
  const dfResidual = cases.n - p;
  const statisticType = spec.model === "logit" && !weighted ? "z" : "t";
  const critical = statisticType === "z" ? Z_975 : tCritical95(dfResidual);
  const estimates = toOriginalScale(design.columns, fitted.gamma);
  const spread = Math.sqrt(computeMoments(y, null, 1).squares / cases.n);
  const coefficients = design.columns.map((column, j): Coefficient => {
    let estimate = estimates[j];
    let se = Math.sqrt(fitted.variances[j]);
    // A group in which the outcome never varies is fitted exactly: clear the rounding noise (0 / 0).
    const negligible = (1e-12 * spread) / column.sd;
    if (spec.model === "ols" && se < negligible) {
      se = 0;
      if (Math.abs(estimate) < negligible) estimate = 0;
    }
    const statistic = estimate === 0 && se === 0 ? 0 : estimate / se;
    const coefficient: Coefficient = {
      term: column.term,
      label: column.label,
      variable: column.variable,
      estimate,
      se,
      statistic,
      p: statisticType === "z" ? normalTwoSidedP(statistic) : tTwoSidedP(statistic, dfResidual),
      ciLow: estimate - critical * se,
      ciHigh: estimate + critical * se,
    };
    if (column.category) coefficient.category = column.category;
    if (column.reference) coefficient.reference = column.reference;
    if (spec.model === "logit") {
      coefficient.oddsRatio = Math.exp(estimate);
      coefficient.oddsRatioLow = Math.exp(coefficient.ciLow);
      coefficient.oddsRatioHigh = Math.exp(coefficient.ciHigh);
    }
    return coefficient;
  });

  const result: RegressionResult = {
    kind: "regression",
    spec,
    model: spec.model,
    outcome: varRef(outcome),
    coefficients,
    dfModel: p - 1,
    dfResidual,
    fit: fitted.fit,
    seType: weighted ? "linearization" : "classical",
    statisticType,
    sample: cases.info,
    warnings,
  };
  if (event) result.event = event;
  if (spec.model === "logit") {
    result.predictedChanges = predictedChanges(dataset, design, fitted.gamma, weights);
    result.iterations = fitted.iterations;
  }
  return result;
}

function eventCodes(spec: RegressionSpec, outcome: VariableMeta, values: Float64Array): number[] {
  if (spec.event && spec.event.length > 0) {
    const codes = [...new Set(spec.event)].sort((a, b) => a - b);
    const unknown = outcome.values && codes.find((code) => !outcome.values!.some((value) => value.code === code));
    if (unknown !== undefined) {
      throw new AnalysisError("INVALID_SPEC", `${unknown} is not one of the categories of "${outcome.label}". Choose the category to predict again.`);
    }
    return codes;
  }
  if (isBinary01(outcome, values)) return [1];
  if (outcome.level === "interval") {
    throw new AnalysisError(
      "WRONG_LEVEL",
      `Logistic regression needs a yes/no outcome, but "${outcome.label}" is a number. Use a linear regression (OLS) instead.`,
    );
  }
  throw new AnalysisError(
    "INVALID_SPEC",
    `Logistic regression predicts whether something happens. Choose which category (or categories) of "${outcome.label}" to predict.`,
  );
}

function buildDesign(dataset: Dataset, spec: RegressionSpec, cases: Cases, warnings: ResultWarning[]): Design {
  const design: Design = {
    n: cases.n,
    columns: [
      { term: "(Intercept)", label: "Intercept", predictor: -1, variable: null, mean: 0, sd: 1, min: 1, max: 1 },
    ],
    numeric: [],
    position: [],
  };
  spec.predictors.forEach((predictor, k) => {
    const variable = requireVariable(dataset, predictor.variable);
    const values = pick(dataset.column(predictor.variable), cases.rows);
    const base = { predictor: k, variable: variable.name };

    if (predictor.as === "numeric") {
      warnings.push(...requireNumeric(variable, values, "Enter it as a categorical predictor instead."));
      const moments = computeMoments(values, cases.weights, 1);
      let min = Infinity;
      let max = -Infinity;
      for (let i = 0; i < values.length; i++) {
        if (values[i] < min) min = values[i];
        if (values[i] > max) max = values[i];
      }
      if (min === max) throw constantPredictor(variable);
      const sd = Math.sqrt(moments.squares / moments.sumW);
      design.numeric.push(values.map((value) => (value - moments.mean) / sd));
      design.position.push(new Int32Array(cases.n).fill(design.columns.length));
      design.columns.push({ ...base, term: variable.name, label: variable.label, mean: moments.mean, sd, min, max });
      return;
    }

    const coded = codeCategories(variable, values);
    if (coded.categories.length < 2) throw constantPredictor(variable);
    warnings.push(...emptyCategoryWarning(variable, coded.empty));
    let reference = 0;
    if (predictor.reference != null) {
      reference = coded.categories.findIndex((category) => category.code === predictor.reference);
      if (reference < 0) {
        throw new AnalysisError(
          "INVALID_SPEC",
          `The reference category "${valueLabel(variable, predictor.reference)}" of "${variable.label}" has no cases in this analysis. Choose another reference category or change your filters.`,
        );
      }
    }
    const referenceCategory = coded.categories[reference];
    const columnOf = coded.categories.map((category, c) => {
      if (c === reference) return -1;
      design.columns.push({
        ...base,
        term: `${variable.name}:${category.code}`,
        label: `${variable.label}: ${category.label} (vs. ${referenceCategory.label})`,
        category,
        reference: referenceCategory,
        mean: 0,
        sd: 1,
        min: 0,
        max: 1,
      });
      return design.columns.length - 1;
    });
    design.numeric.push(null);
    design.position.push(Int32Array.from(coded.index, (c) => columnOf[c]));
    if (cases.n >= 30) {
      const sizes = new Int32Array(coded.categories.length);
      for (let i = 0; i < cases.n; i++) sizes[coded.index[i]]++;
      warnings.push(
        ...smallGroupWarning(
          coded.categories.filter((_, c) => sizes[c] < 30).map((category) => `${variable.label}: ${category.label}`),
          "category",
        ),
      );
    }
  });
  if (design.columns.length > MAX_COLUMNS) {
    throw new AnalysisError(
      "TOO_MANY_CATEGORIES",
      `This model has ${design.columns.length} coefficients, which is too many to read. Use fewer predictors, or predictors with fewer categories.`,
    );
  }
  return design;
}

function constantPredictor(variable: VariableMeta): AnalysisError {
  return new AnalysisError(
    "CONSTANT",
    `Every case in this analysis has the same value on "${variable.label}", so its effect cannot be estimated. Remove it from the predictors, or check whether a filter fixes its value.`,
  );
}

/** Writes the non-zero entries of one case into `at` / `value` and returns how many there are. */
function readRow(design: Design, i: number, at: Int32Array, value: Float64Array): number {
  at[0] = 0;
  value[0] = 1;
  let count = 1;
  for (let k = 0; k < design.position.length; k++) {
    const column = design.position[k][i];
    if (column < 0) continue;
    const numeric = design.numeric[k];
    at[count] = column;
    value[count++] = numeric ? numeric[i] : 1;
  }
  return count;
}

const rowBuffers = (design: Design) => {
  const size = design.position.length + 1;
  return { at: new Int32Array(size), value: new Float64Array(size) };
};

/** X' diag(weights) X, full symmetric matrix. */
function crossProduct(design: Design, weights: Float64Array): Float64Array {
  const p = design.columns.length;
  const out = new Float64Array(p * p);
  const { at, value } = rowBuffers(design);
  for (let i = 0; i < design.n; i++) {
    const count = readRow(design, i, at, value);
    const w = weights[i];
    for (let a = 0; a < count; a++) {
      const scaled = w * value[a];
      const offset = at[a] * p;
      for (let b = a; b < count; b++) out[offset + at[b]] += scaled * value[b];
    }
  }
  return symmetrize(out, p);
}

/** X' v. */
function crossVector(design: Design, v: Float64Array): Float64Array {
  const out = new Float64Array(design.columns.length);
  const { at, value } = rowBuffers(design);
  for (let i = 0; i < design.n; i++) {
    const count = readRow(design, i, at, value);
    for (let a = 0; a < count; a++) out[at[a]] += v[i] * value[a];
  }
  return out;
}

/** X beta. */
function linearPredictor(design: Design, beta: Float64Array): Float64Array {
  const out = new Float64Array(design.n);
  const { at, value } = rowBuffers(design);
  for (let i = 0; i < design.n; i++) {
    const count = readRow(design, i, at, value);
    let sum = 0;
    for (let a = 0; a < count; a++) sum += beta[at[a]] * value[a];
    out[i] = sum;
  }
  return out;
}

/**
 * Linearization (Taylor series) standard errors as survey::svyglm computes them. A case's influence on the
 * coefficients is A⁻¹ x · (weight × residual); the variance is the sum of squared influences · N/(N-1), where N is
 * the size of the full design (cases outside the subset have an influence of zero).
 *
 * Summing squared influences, rather than multiplying out A⁻¹ (sum of s s') A⁻¹, keeps standard errors accurate
 * even when they are (nearly) zero.
 */
function linearizedVariances(design: Design, inverse: Float64Array, scores: Float64Array, varianceScale: number): Float64Array {
  const p = design.columns.length;
  const transform = originalScaleTransform(design.columns);
  const influence = new Float64Array(p * p); // transform · inverse
  for (let i = 0; i < p; i++) {
    for (let j = 0; j < p; j++) {
      influence[i * p + j] = transform[i * p + i] * inverse[i * p + j];
      if (i === 0) for (let k = 1; k < p; k++) influence[j] += transform[k] * inverse[k * p + j];
    }
  }
  const { at, value } = rowBuffers(design);
  const squares = new Float64Array(p);
  const totals = new Float64Array(p);
  for (let i = 0; i < design.n; i++) {
    const count = readRow(design, i, at, value);
    const score = scores[i];
    for (let j = 0; j < p; j++) {
      let sum = 0;
      for (let a = 0; a < count; a++) sum += influence[j * p + at[a]] * value[a];
      sum *= score;
      totals[j] += sum;
      squares[j] += sum * sum;
    }
  }
  const designSize = varianceScale > 1 ? varianceScale / (varianceScale - 1) : design.n;
  return squares.map((sum, j) => varianceScale * Math.max(0, sum - (totals[j] * totals[j]) / designSize));
}

/** Model-based variances (inverse information), on the original scale of the predictors. */
function modelVariances(design: Design, inverse: Float64Array, dispersion: number): Float64Array {
  const p = design.columns.length;
  const covariance = sandwich(originalScaleTransform(design.columns), inverse, p);
  return Float64Array.from({ length: p }, (_, j) => covariance[j * p + j] * dispersion);
}

interface Fitted {
  /** Coefficients of the internally standardized columns. */
  gamma: Float64Array;
  /** Squared standard errors of the coefficients on their original scale. */
  variances: Float64Array;
  fit: RegressionFit;
  warnings: ResultWarning[];
  iterations?: number;
}

function singularError(design: Design, dependent: number): AnalysisError {
  const column = design.columns[dependent];
  return new AnalysisError(
    "SINGULAR",
    `"${column.label}" can be worked out exactly from the other predictors, so their effects cannot be separated. Remove one of the overlapping predictors.`,
  );
}

function fitOls(design: Design, y: Float64Array, weights: Float64Array, cases: Cases): Fitted {
  const { n } = design;
  const p = design.columns.length;
  const factor = cholesky(crossProduct(design, weights), p, COLLINEARITY_TOLERANCE);
  if ("dependentColumn" in factor) throw singularError(design, factor.dependentColumn);

  const outcome = computeMoments(y, cases.weights, 1);
  // Solve for the centred outcome, then refine once on the residuals to remove rounding error.
  const gamma = new Float64Array(p);
  const residual = y.map((value) => value - outcome.mean);
  const weightedResidual = new Float64Array(n);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) weightedResidual[i] = weights[i] * residual[i];
    const step = solveCholesky(factor, crossVector(design, weightedResidual));
    const change = linearPredictor(design, step);
    for (let j = 0; j < p; j++) gamma[j] += step[j];
    for (let i = 0; i < n; i++) residual[i] -= change[i];
  }
  gamma[0] += outcome.mean;

  let sse = 0;
  let sst = 0;
  for (let i = 0; i < n; i++) {
    sse += weights[i] * residual[i] * residual[i];
    sst += weights[i] * (y[i] - outcome.mean) ** 2;
    weightedResidual[i] = weights[i] * residual[i];
  }
  const dfResidual = n - p;
  const variance = sse / dfResidual;
  const r2 = 1 - sse / sst;
  const fit: RegressionFit = {
    r2,
    adjR2: 1 - ((1 - r2) * (n - 1)) / dfResidual,
    sigma: Math.sqrt(variance),
  };
  const inverse = invertCholesky(factor);
  if (cases.weights) {
    return { gamma, variances: linearizedVariances(design, inverse, weightedResidual, cases.varianceScale), fit, warnings: [] };
  }
  fit.fDf1 = p - 1;
  fit.fDf2 = dfResidual;
  fit.fStatistic = (sst - sse) / (p - 1) / variance;
  fit.fP = fUpperP(fit.fStatistic, fit.fDf1, fit.fDf2);
  return { gamma, variances: modelVariances(design, inverse, variance), fit, warnings: [] };
}

const EPSILON = 2.220446049250313e-16;
/** R's logit link functions, including their guards for |eta| > 30. */
const expEta = (eta: number) => (eta < -30 ? EPSILON : eta > 30 ? 1 / EPSILON : Math.exp(eta));
const inverseLogit = (eta: number) => {
  const e = expEta(eta);
  return e / (1 + e);
};
const logitSlope = (eta: number) => {
  if (Math.abs(eta) > 30) return EPSILON;
  const e = Math.exp(eta);
  return e / ((1 + e) * (1 + e));
};

function binomialDeviance(y: Float64Array, mu: (i: number) => number, weights: Float64Array): number {
  let sum = 0;
  for (let i = 0; i < y.length; i++) {
    const m = mu(i);
    sum += weights[i] * Math.log(y[i] === 1 ? m : 1 - m);
  }
  return -2 * sum;
}

/** Iteratively reweighted least squares, step for step as R's glm.fit (same start, same stopping rule). */
function fitLogit(design: Design, y: Float64Array, weights: Float64Array, cases: Cases): Fitted {
  const { n } = design;
  const p = design.columns.length;
  const check = cholesky(crossProduct(design, weights), p, COLLINEARITY_TOLERANCE);
  if ("dependentColumn" in check) throw singularError(design, check.dependentColumn);

  const mu = new Float64Array(n);
  let eta: Float64Array = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const start = (weights[i] * y[i] + 0.5) / (weights[i] + 1);
    eta[i] = Math.log(start / (1 - start));
    mu[i] = inverseLogit(eta[i]);
  }
  let deviance = binomialDeviance(y, (i) => mu[i], weights);
  let gamma: Float64Array = new Float64Array(p);
  let inverse: Float64Array = new Float64Array(p * p);
  let converged = false;
  let brokeDown = false;
  let iterations = 0;
  const working = new Float64Array(n);
  const score = new Float64Array(n);

  while (iterations < MAX_ITERATIONS && !converged) {
    for (let i = 0; i < n; i++) {
      const slope = logitSlope(eta[i]);
      working[i] = (weights[i] * slope * slope) / (mu[i] * (1 - mu[i]));
      score[i] = working[i] * (eta[i] + (y[i] - mu[i]) / slope);
    }
    const factor = cholesky(crossProduct(design, working), p, 1e-14);
    if ("dependentColumn" in factor) {
      brokeDown = true; // fitted probabilities have collapsed to 0 or 1
      break;
    }
    const next = solveCholesky(factor, crossVector(design, score));
    const nextEta = linearPredictor(design, next);
    const nextDeviance = binomialDeviance(y, (i) => inverseLogit(nextEta[i]), weights);
    if (!Number.isFinite(nextDeviance)) {
      brokeDown = true;
      break;
    }
    gamma = next;
    inverse = invertCholesky(factor);
    eta = nextEta;
    for (let i = 0; i < n; i++) mu[i] = inverseLogit(eta[i]);
    iterations++;
    converged = Math.abs(nextDeviance - deviance) / (0.1 + Math.abs(nextDeviance)) < DEVIANCE_TOLERANCE;
    deviance = nextDeviance;
  }

  let variances: Float64Array;
  if (cases.weights) {
    // Scores use the residuals at the final estimates with the weights of the last iteration, as svyglm does.
    for (let i = 0; i < n; i++) score[i] = (working[i] * (y[i] - mu[i])) / logitSlope(eta[i]);
    variances = linearizedVariances(design, inverse, score, cases.varianceScale);
  } else {
    variances = modelVariances(design, inverse, 1);
  }

  let sumY = 0;
  let correct = 0;
  let largestEta = 0;
  for (let i = 0; i < n; i++) {
    sumY += weights[i] * y[i];
    if (mu[i] > 0.5 === (y[i] === 1)) correct += weights[i];
    largestEta = Math.max(largestEta, Math.abs(eta[i]));
  }
  const share = sumY / n;
  const nullDeviance = binomialDeviance(y, () => share, weights);
  return {
    gamma,
    variances,
    iterations,
    fit: {
      nullDeviance,
      deviance,
      pseudoR2: 1 - deviance / nullDeviance,
      percentCorrect: (100 * correct) / n,
    },
    warnings: logitWarnings(design, y, inverse, converged && !brokeDown, brokeDown, largestEta),
  };
}

function logitWarnings(
  design: Design,
  y: Float64Array,
  inverse: Float64Array,
  converged: boolean,
  brokeDown: boolean,
  largestEta: number,
): ResultWarning[] {
  const p = design.columns.length;
  const warnings: ResultWarning[] = [];
  const culprits = new Set<string>();

  // A category in which everyone (or no one) has the outcome has no finite estimate.
  design.position.forEach((position, k) => {
    if (design.numeric[k]) return;
    const size = new Float64Array(p + 1);
    const events = new Float64Array(p + 1);
    for (let i = 0; i < design.n; i++) {
      size[position[i] + 1]++;
      events[position[i] + 1] += y[i];
    }
    for (let c = 0; c <= p; c++) {
      if (size[c] === 0 || (events[c] > 0 && events[c] < size[c])) continue;
      const column = c === 0 ? design.columns.find((column) => column.predictor === k)! : design.columns[c - 1];
      const category = c === 0 ? column.reference! : column.category!;
      culprits.add(`everyone in "${category.label}" has the same outcome`);
    }
  });
  // Otherwise: fitted values running off to 0 or 1 with an exploding standard error.
  // (inverse is the model-based covariance on the standardized scale.)
  let exploding = false;
  for (let j = 1; j < p; j++) if (Math.sqrt(inverse[j * p + j]) > 50) exploding = true;
  const separated = culprits.size > 0 || brokeDown || (largestEta > 15 && (exploding || !converged));

  if (separated) {
    const detail = culprits.size > 0 ? ` (${[...culprits].slice(0, 3).join("; ")})` : "";
    warnings.push({
      code: "SEPARATION",
      message: `A predictor, or a combination of predictors, predicts the outcome perfectly for some cases${detail}. The affected coefficients and their standard errors are not meaningful. Combine categories or remove that predictor.`,
    });
  }
  if (!converged) {
    warnings.push({
      code: "NOT_CONVERGED",
      message: "The estimation did not settle on a final answer, so do not rely on these coefficients. Try fewer predictors or larger categories.",
    });
  }
  return warnings;
}

/** Undoes the internal standardization: b = g / sd for slopes, and the intercept absorbs the means. */
function originalScaleTransform(columns: Column[]): Float64Array {
  const p = columns.length;
  const transform = new Float64Array(p * p);
  columns.forEach((column, j) => {
    transform[j * p + j] = 1 / column.sd;
    if (j > 0) transform[j] = -column.mean / column.sd;
  });
  return transform;
}

function toOriginalScale(columns: Column[], gamma: Float64Array): Float64Array {
  const estimates = gamma.map((value, j) => value / columns[j].sd);
  for (let j = 1; j < columns.length; j++) estimates[0] -= (columns[j].mean / columns[j].sd) * gamma[j];
  return estimates;
}

function predictedChanges(dataset: Dataset, design: Design, gamma: Float64Array, weights: Float64Array): PredictedChange[] {
  const totals = crossVector(design, weights);
  const means = totals.map((total) => total / totals[0]);
  let atMeans = 0;
  for (let j = 0; j < gamma.length; j++) atMeans += gamma[j] * means[j];
  const standardized = (k: number, x: number) => (x - design.columns[k].mean) / design.columns[k].sd;
  const probability = (eta: number) => 1 / (1 + Math.exp(-eta));

  return design.columns.slice(1).map((column, index): PredictedChange => {
    const j = index + 1;
    const variable = dataset.variable(column.variable!);
    if (column.category) {
      // A category is compared with its predictor's reference category: every dummy of the same predictor is 0
      // for the reference, and only this one is 1 for the category. Other predictors stay at their means.
      let atReference = atMeans;
      design.columns.forEach((other, k) => {
        if (k > 0 && other.predictor === column.predictor) atReference += gamma[k] * (standardized(k, 0) - means[k]);
      });
      return {
        term: column.term,
        label: column.label,
        from: 0,
        to: 1,
        fromLabel: column.reference ? column.reference.label : `Not ${column.category.label}`,
        toLabel: column.category.label,
        probabilityFrom: probability(atReference),
        probabilityTo: probability(atReference + gamma[j] * (standardized(j, 1) - standardized(j, 0))),
      };
    }
    const probabilityAt = (x: number) => probability(atMeans + gamma[j] * (standardized(j, x) - means[j]));
    return {
      term: column.term,
      label: column.label,
      from: column.min,
      to: column.max,
      fromLabel: valueLabel(variable, column.min),
      toLabel: valueLabel(variable, column.max),
      probabilityFrom: probabilityAt(column.min),
      probabilityTo: probabilityAt(column.max),
    };
  });
}
