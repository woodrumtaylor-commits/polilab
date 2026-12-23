/**
 * The analysis contract: what can be asked (specs) and what comes back (results).
 *
 * Everything downstream is written against these types: the engine (this folder), the plain-English
 * interpretations (lib/interpret), the R code generator (lib/rcode), the workspace UI, the lab
 * library and the grader. Additive changes (new optional fields) are fine. Renaming or removing a
 * field breaks other modules: avoid it, and if it is unavoidable, update every consumer.
 *
 * Conventions
 * - Percentages are on a 0–100 scale. p-values are on a 0–1 scale.
 * - "n" is always an unweighted count of rows. Weighted quantities say so in their name.
 * - Confidence intervals are 95%.
 * - Categories keep the order of the variable's value labels (ascending code).
 */

import type { MeasurementLevel, Tone } from "@/lib/data/types";

/* ------------------------------------------------------------------ specs */

export type AnalysisKind = "describe" | "crosstab" | "means" | "correlation" | "regression";

export interface Filter {
  variable: string;
  /** Keep rows whose value is one of these codes. */
  in?: number[];
  /** Keep rows with value >= min. */
  min?: number;
  /** Keep rows with value <= max. */
  max?: number;
}

interface SpecBase {
  /** Dataset id, e.g. "cps2024". */
  dataset: string;
  /** Use survey weights. Treated as false when the dataset has none. */
  weighted: boolean;
  /** A row must pass every filter. Rows missing on a filter variable are dropped. */
  filters?: Filter[];
}

/** One variable: a frequency table (nominal / ordinal) or summary statistics (interval). */
export interface DescribeSpec extends SpecBase {
  kind: "describe";
  variable: string;
}

/** Cross-tabulation. By convention the dependent variable is the row, the independent variable the column. */
export interface CrosstabSpec extends SpecBase {
  kind: "crosstab";
  row: string;
  col: string;
  /** Optional control variable: one table per category of it ("controlled comparison"). */
  control?: string;
}

/** Mean of a numeric outcome within each category of a grouping variable. */
export interface MeansSpec extends SpecBase {
  kind: "means";
  outcome: string;
  group: string;
  control?: string;
}

/** Pearson correlation and scatterplot of two numeric variables. */
export interface CorrelationSpec extends SpecBase {
  kind: "correlation";
  x: string;
  y: string;
}

export interface PredictorSpec {
  variable: string;
  /** "numeric": enter the codes as a number. "categorical": one dummy per category except the reference. */
  as: "numeric" | "categorical";
  /** Reference category code for a categorical predictor. Defaults to the lowest code present. */
  reference?: number;
}

export interface RegressionSpec extends SpecBase {
  kind: "regression";
  model: "ols" | "logit";
  outcome: string;
  /**
   * Logit only: the outcome codes that count as 1 ("the event"). Every other non-missing code counts as 0.
   * Defaults to [1] when the outcome is coded 0/1.
   */
  event?: number[];
  predictors: PredictorSpec[];
}

export type AnalysisSpec = DescribeSpec | CrosstabSpec | MeansSpec | CorrelationSpec | RegressionSpec;

/* ---------------------------------------------------------- shared pieces */

export interface VarRef {
  name: string;
  label: string;
  level: MeasurementLevel;
}

export interface Category {
  code: number;
  label: string;
  tone?: Tone;
}

export interface SampleInfo {
  /** Rows in the dataset. */
  nTotal: number;
  /** Rows that pass the filters (and, when weighted, have a usable weight). */
  nEligible: number;
  /** Rows actually used: eligible and non-missing on every variable in the analysis. */
  nValid: number;
  /** nEligible - nValid. */
  nMissing: number;
  /** True when survey weights were applied. */
  weighted: boolean;
  /** Column name of the weight used (e.g. "weight_post"), or null. */
  weightName: string | null;
  /** Human label of the weight used, or null. */
  weightLabel: string | null;
  /** Kish effective sample size, (sum w)^2 / sum w^2, when weighted. */
  effectiveN?: number;
}

export type WarningCode =
  | "SMALL_EXPECTED_COUNTS" // chi-square: more than 20% of cells have an expected count below 5
  | "SMALL_GROUP" // a group or table has fewer than 30 cases
  | "ORDINAL_AS_NUMERIC" // an ordinal variable was treated as a numeric scale
  | "MANY_CATEGORIES" // a table is too wide/long to read comfortably
  | "EMPTY_CATEGORY" // a category was dropped because it has no cases
  | "NOT_CONVERGED" // iterative fit stopped at the iteration limit
  | "SEPARATION"; // logit: a predictor (almost) perfectly predicts the outcome

export interface ResultWarning {
  code: WarningCode;
  message: string;
}

interface ResultBase {
  sample: SampleInfo;
  warnings: ResultWarning[];
}

/* --------------------------------------------------------------- describe */

export interface FrequencyRow extends Category {
  /** Unweighted count. */
  n: number;
  /** Valid percent (weighted when the analysis is weighted). */
  percent: number;
  /** Running total of `percent`. Present for ordinal and interval variables. */
  cumulativePercent?: number;
  /** Standard error of `percent`, in percentage points. */
  se: number;
  ciLow: number;
  ciHigh: number;
}

export interface NumericSummary {
  n: number;
  mean: number;
  /** Standard error of the mean. */
  se: number;
  ciLow: number;
  ciHigh: number;
  sd: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
}

export interface HistogramBin {
  /** Bin covers x0 <= value < x1 (the last bin includes x1). */
  x0: number;
  x1: number;
  n: number;
  percent: number;
}

export interface DescribeResult extends ResultBase {
  kind: "describe";
  spec: DescribeSpec;
  variable: VarRef;
  /** Nominal and ordinal variables, and interval variables with at most 25 distinct values. */
  frequencies?: FrequencyRow[];
  /** Most common category or categories (ties). Present whenever `frequencies` is. */
  mode?: Category[];
  /** Category containing the median case. Ordinal variables only. */
  median?: Category;
  /** Interval variables only. */
  summary?: NumericSummary;
  /** Interval variables only. */
  histogram?: HistogramBin[];
}

/* --------------------------------------------------------------- crosstab */

export interface ChiSquareTest {
  /** "pearson" when unweighted; "rao-scott" (second-order corrected F) when weighted. */
  method: "pearson" | "rao-scott";
  /** Pearson X² (computed on the weighted table rescaled to n when weighted). */
  chi2: number;
  /** (rows - 1) × (columns - 1). */
  df: number;
  p: number;
  /** Rao–Scott only: the F statistic and its numerator / denominator degrees of freedom. */
  f?: number;
  ndf?: number;
  ddf?: number;
}

export interface MarginTotal {
  n: number;
  /** Weighted count rescaled so the table sums to n (equals `n` when unweighted). */
  weightedN: number;
  /** Share of the whole table. */
  percent: number;
}

export interface CrosstabTable {
  rowCats: Category[];
  colCats: Category[];
  /** Unweighted counts, [row][col]. */
  counts: number[][];
  /** Weighted counts rescaled to sum to n, [row][col]. Equals `counts` when unweighted. */
  weightedCounts: number[][];
  /** Percent within each column (columns sum to 100). The usual reading when the IV is in the columns. */
  colPercent: number[][];
  /** Percent within each row (rows sum to 100). */
  rowPercent: number[][];
  /** Percent of the whole table. */
  totalPercent: number[][];
  rowTotals: MarginTotal[];
  colTotals: MarginTotal[];
  n: number;
  /** Null when the test cannot be computed (fewer than two rows or columns with cases). */
  test: ChiSquareTest | null;
  /** Cramér's V from `test.chi2`; null when `test` is null. */
  cramersV: number | null;
  /** Number of cells whose expected count is below 5. */
  cellsBelow5: number;
}

export interface CrosstabResult extends ResultBase {
  kind: "crosstab";
  spec: CrosstabSpec;
  row: VarRef;
  col: VarRef;
  control?: VarRef;
  /** The table over all valid cases (with a control: cases non-missing on all three variables). */
  table: CrosstabTable;
  /** With a control variable: one table per control category. */
  layers?: { category: Category; table: CrosstabTable }[];
}

/* ------------------------------------------------------------------ means */

export interface GroupMean {
  category: Category;
  n: number;
  mean: number;
  sd: number;
  se: number;
  ciLow: number;
  ciHigh: number;
}

export interface MeansTest {
  /**
   * welch-t     unweighted, two groups (R: t.test)
   * anova-f     unweighted, three or more groups (R: oneway.test(var.equal = TRUE))
   * svy-t       weighted, two groups (R: survey::svyttest)
   * svy-wald-f  weighted, three or more groups (R: survey::regTermTest on svyglm)
   */
  method: "welch-t" | "anova-f" | "svy-t" | "svy-wald-f";
  statistic: number;
  /** t tests: degrees of freedom. F tests: numerator degrees of freedom. */
  df: number;
  /** F tests only: denominator degrees of freedom. */
  df2?: number;
  p: number;
}

export interface MeanDifference {
  /** Codes of the two groups compared: estimate = mean(second) - mean(first). */
  between: [number, number];
  estimate: number;
  se: number;
  ciLow: number;
  ciHigh: number;
}

export interface MeansTable {
  groups: GroupMean[];
  overall: { n: number; mean: number; sd: number; se: number; ciLow: number; ciHigh: number };
  /** Null when fewer than two groups have cases. */
  test: MeansTest | null;
  /** Present when exactly two groups have cases. */
  difference?: MeanDifference;
  /** Share of the outcome's variance between groups (0–1). */
  etaSquared: number | null;
}

export interface MeansResult extends ResultBase {
  kind: "means";
  spec: MeansSpec;
  outcome: VarRef;
  group: VarRef;
  control?: VarRef;
  table: MeansTable;
  layers?: { category: Category; table: MeansTable }[];
}

/* ------------------------------------------------------------ correlation */

/** What to draw. The correlation itself always uses every valid case. */
export type ScatterPoints =
  /** Small datasets (up to 2,000 valid cases): every case. `labels` when the dataset has row labels. */
  | { mode: "raw"; x: number[]; y: number[]; labels?: string[] }
  /** Both variables take few distinct values: one bubble per (x, y) combination, sized by share. */
  | { mode: "cells"; cells: { x: number; y: number; n: number; percent: number }[] }
  /** Large continuous data: a fixed-seed random sample of cases. */
  | { mode: "sample"; x: number[]; y: number[]; sampledFrom: number };

export interface CorrelationResult extends ResultBase {
  kind: "correlation";
  spec: CorrelationSpec;
  x: VarRef;
  y: VarRef;
  /** Pearson r. */
  r: number;
  r2: number;
  /** Test that the true correlation is zero (equivalently, that the slope of y on x is zero). */
  test: { statistic: number; df: number; p: number };
  /** Least-squares line of y on x. */
  line: { intercept: number; slope: number; slopeSe: number };
  points: ScatterPoints;
}

/* ------------------------------------------------------------- regression */

export interface Coefficient {
  /** Stable id: "(Intercept)", "educ" for a numeric predictor, "pid3:2" for the dummy of code 2. */
  term: string;
  /** Readable label: "Intercept", "Education", "Party ID: Republican (vs. Democrat)". */
  label: string;
  /** Variable name; null for the intercept. */
  variable: string | null;
  /** Dummy terms only: the category this coefficient is for, and the reference category. */
  category?: Category;
  reference?: Category;
  estimate: number;
  se: number;
  /** t or z, see RegressionResult.statisticType. */
  statistic: number;
  p: number;
  ciLow: number;
  ciHigh: number;
  /** Logit only: exp(estimate) and its interval. */
  oddsRatio?: number;
  oddsRatioLow?: number;
  oddsRatioHigh?: number;
}

/**
 * Logit only: how the predicted probability changes as one predictor moves, the other predictors held at their
 * (weighted) means. A numeric predictor moves from its lowest to its highest observed value. A category of a
 * categorical predictor is compared with that predictor's reference category (all of its other categories at 0).
 */
export interface PredictedChange {
  term: string;
  label: string;
  /** Numeric predictors: the lowest and highest observed values. Categories: 0 (the reference category) and 1. */
  from: number;
  to: number;
  fromLabel: string;
  toLabel: string;
  /** Predicted probabilities, 0–1. */
  probabilityFrom: number;
  probabilityTo: number;
}

export interface RegressionFit {
  /** OLS. */
  r2?: number;
  adjR2?: number;
  /** OLS residual standard error. */
  sigma?: number;
  /** OLS overall F test (unweighted only). */
  fStatistic?: number;
  fDf1?: number;
  fDf2?: number;
  fP?: number;
  /** Logit. */
  nullDeviance?: number;
  deviance?: number;
  /** Logit: McFadden's pseudo R², 1 - deviance / nullDeviance. */
  pseudoR2?: number;
  /** Logit: percent of cases classified correctly at a 0.5 cut-off. */
  percentCorrect?: number;
}

export interface RegressionResult extends ResultBase {
  kind: "regression";
  spec: RegressionSpec;
  model: "ols" | "logit";
  outcome: VarRef;
  /** Logit only: which outcome categories count as 1. */
  event?: { codes: number[]; label: string };
  /** Intercept first, then predictors in spec order (dummies in code order). */
  coefficients: Coefficient[];
  dfModel: number;
  dfResidual: number;
  fit: RegressionFit;
  /** "classical" when unweighted; "linearization" (design-based, as survey::svyglm) when weighted. */
  seType: "classical" | "linearization";
  statisticType: "t" | "z";
  /** Logit only. */
  predictedChanges?: PredictedChange[];
  iterations?: number;
}

/* ------------------------------------------------------------------ union */

export type AnalysisResult = DescribeResult | CrosstabResult | MeansResult | CorrelationResult | RegressionResult;

export type ResultFor<S extends AnalysisSpec> = Extract<AnalysisResult, { kind: S["kind"] }>;
