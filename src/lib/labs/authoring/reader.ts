/**
 * Runs analyses for the lab definitions and hands back figures as the workspace prints them.
 * The formatting comes from the workspace itself, so a key always matches the screen.
 */
import { coef, count, fixed, num, pct, pValue, ratio } from "@/components/workspace/format";
import type { Dataset } from "@/lib/data/dataset";
import { runAnalysis } from "@/lib/stats";
import type { AnalysisSpec, Category, Coefficient, CrosstabTable, DescribeSpec, Filter, PredictorSpec, ResultFor } from "@/lib/stats/types";
import { need, shownReading } from "./reading";

export interface RunOptions {
  weighted?: boolean;
  filters?: Filter[];
}

export type LabReader = ReturnType<typeof createReader>;

/** Groups smaller than this make unstable questions. */
const MIN_GROUP = 200;

export function createReader(dataset: Dataset) {
  const cache = new Map<string, unknown>();
  function run<S extends AnalysisSpec>(spec: S): ResultFor<S> {
    const key = JSON.stringify(spec);
    if (!cache.has(key)) cache.set(key, runAnalysis(dataset, spec));
    return cache.get(key) as ResultFor<S>;
  }
  const base = ({ weighted = dataset.hasWeights, filters }: RunOptions) => ({ dataset: dataset.id, weighted, ...(filters ? { filters } : {}) });

  /** A filter that keeps the named categories. */
  function only(variable: string, ...labels: string[]): Filter {
    const values = dataset.variable(variable).values ?? [];
    const codes = labels.map((label) => found(values.find((value) => value.label === label), label, variable).code);
    return { variable, in: codes.sort((a, b) => a - b) };
  }

  function describe(variable: string, options: RunOptions = {}) {
    const spec: DescribeSpec = { kind: "describe", ...base(options), variable };
    const result = run(spec);
    const row = (label: string) => found(result.frequencies?.find((r) => r.label === label), label, variable);
    const summary = () => found(result.summary, "summary", variable);
    const show = (value: number, text: string) => shownReading(value, text, spec);
    return {
      spec,
      pct: (label: string) => show(row(label).percent, pct(row(label).percent)),
      cumulative: (label: string) => {
        const value = found(row(label).cumulativePercent, "cumulative percent", variable);
        return show(value, pct(value));
      },
      n: (label: string) => show(row(label).n, count(row(label).n)),
      total: () => show(result.sample.nValid, count(result.sample.nValid)),
      missing: () => show(result.sample.nMissing, count(result.sample.nMissing)),
      ciLow: (label: string) => show(row(label).ciLow, pct(row(label).ciLow)),
      ciHigh: (label: string) => show(row(label).ciHigh, pct(row(label).ciHigh)),
      /** The margin of error as "What this shows" prints it. */
      margin: (label: string) => show(1.96 * row(label).se, (1.96 * row(label).se).toFixed(1)),
      mean: () => show(summary().mean, num(summary().mean)),
      median: () => show(summary().median, num(summary().median)),
      sd: () => show(summary().sd, num(summary().sd)),
      q1: () => show(summary().q1, num(summary().q1)),
      q3: () => show(summary().q3, num(summary().q3)),
      /** Median category of an ordinal variable. */
      medianLabel: result.median?.label ?? "",
      /** Categories from most to least common. */
      ranked: [...(result.frequencies ?? [])].sort((a, b) => b.percent - a.percent).map((r) => r.label),
    };
  }

  function readTable(table: CrosstabTable, spec: AnalysisSpec) {
    const cell = (grid: number[][], rowLabel: string, colLabel: string) => {
      const j = indexOf(table.colCats, colLabel);
      need(table.colTotals[j].n >= MIN_GROUP, `"${colLabel}" has only ${table.colTotals[j].n} cases: too few for a stable question.`);
      return grid[indexOf(table.rowCats, rowLabel)][j];
    };
    const show = (value: number, text: string) => shownReading(value, text, spec);
    const test = found(table.test, "test", "crosstab");
    return {
      /** Percent of the column. */
      pct: (row: string, col: string) => show(cell(table.colPercent, row, col), pct(cell(table.colPercent, row, col))),
      /** Percent of the row (the "Across rows" setting). */
      rowPct: (row: string, col: string) => show(cell(table.rowPercent, row, col), pct(cell(table.rowPercent, row, col))),
      totalPct: (row: string) => {
        const { percent } = table.rowTotals[indexOf(table.rowCats, row)];
        return show(percent, pct(percent));
      },
      n: () => show(table.n, count(table.n)),
      v: () => show(table.cramersV!, num(table.cramersV!)),
      p: test.p,
      pShown: () => show(test.p, pValue(test.p)),
    };
  }

  function crosstab(row: string, col: string, options: RunOptions & { control?: string } = {}) {
    const spec: AnalysisSpec = { kind: "crosstab", ...base(options), row, col, ...(options.control ? { control: options.control } : {}) };
    const result = run(spec);
    return {
      spec,
      ...readTable(result.table, spec),
      layer: (label: string) => readTable(found(result.layers?.find((l) => l.category.label === label), label, options.control ?? "control").table, spec),
    };
  }

  function means(outcome: string, group: string, options: RunOptions = {}) {
    const spec: AnalysisSpec = { kind: "means", ...base(options), outcome, group };
    const { table } = run(spec);
    const test = found(table.test, "test", outcome);
    const of = (label: string) => found(table.groups.find((g) => g.category.label === label), label, group);
    const difference = () => found(table.difference, "difference", outcome);
    const show = (value: number, text = num(value)) => shownReading(value, text, spec);
    return {
      spec,
      mean: (label: string) => show(of(label).mean),
      sd: (label: string) => show(of(label).sd),
      se: (label: string) => show(of(label).se),
      n: () => show(table.overall.n, count(table.overall.n)),
      diff: () => show(difference().estimate),
      ciLow: () => show(difference().ciLow),
      ciHigh: () => show(difference().ciHigh),
      p: test.p,
      pShown: () => show(test.p, pValue(test.p)),
      eta2: () => show(table.etaSquared!, fixed(table.etaSquared!, 3)),
    };
  }

  function correlation(x: string, y: string, options: RunOptions = {}) {
    const spec: AnalysisSpec = { kind: "correlation", ...base(options), x, y };
    const result = run(spec);
    const show = (value: number, text: string) => shownReading(value, text, spec);
    return {
      spec,
      r: () => show(result.r, fixed(result.r, 3)),
      r2: () => show(result.r2, fixed(result.r2, 3)),
      slope: () => show(result.line.slope, coef(result.line.slope)),
      intercept: () => show(result.line.intercept, coef(result.line.intercept)),
      p: result.test.p,
    };
  }

  /** Every predictor is entered as a number, the workspace's default for 0/1, ordinal and interval variables. */
  function regression(model: "ols" | "logit", outcome: string, predictors: string[], options: RunOptions = {}) {
    const spec: AnalysisSpec = {
      kind: "regression",
      ...base(options),
      model,
      outcome,
      predictors: predictors.map((variable): PredictorSpec => ({ variable, as: "numeric" })),
    };
    const { coefficients, predictedChanges, fit } = run(spec);
    const show = (value: number, text: string) => shownReading(value, text, spec);
    const term = (variable: string | null): Coefficient => found(coefficients.find((c) => c.variable === variable), variable ?? "intercept", outcome);
    const change = (variable: string) => found(predictedChanges?.find((c) => c.term === variable), variable, "predicted changes");
    return {
      spec,
      b: (variable: string) => show(term(variable).estimate, coef(term(variable).estimate)),
      intercept: () => show(term(null).estimate, coef(term(null).estimate)),
      odds: (variable: string) => show(term(variable).oddsRatio!, ratio(term(variable).oddsRatio!)),
      p: (variable: string) => term(variable).p,
      pShown: (variable: string) => show(term(variable).p, pValue(term(variable).p)),
      r2: () => show(fit.r2!, fixed(fit.r2!, 3)),
      adjR2: () => show(fit.adjR2!, fixed(fit.adjR2!, 3)),
      percentCorrect: () => show(fit.percentCorrect!, pct(fit.percentCorrect!)),
      /** Predicted chance at the lowest and the highest value of a predictor, the others at their averages. */
      chanceLow: (variable: string) => show(change(variable).probabilityFrom * 100, pct(change(variable).probabilityFrom * 100)),
      chanceHigh: (variable: string) => show(change(variable).probabilityTo * 100, pct(change(variable).probabilityTo * 100)),
    };
  }

  /** Row labels (state names) from the lowest to the highest value of a variable. */
  function rankedRows(variable: string): { label: string; value: number }[] {
    const labels = found(dataset.meta.rowLabels, "row labels", dataset.id);
    return [...dataset.column(variable)].map((value, i) => ({ label: labels[i], value })).sort((a, b) => a.value - b.value);
  }

  const sum = (variable: string) => dataset.column(variable).reduce((total, value) => total + value, 0);

  return { dataset, only, describe, crosstab, means, correlation, regression, rankedRows, sum };
}

function found<T>(value: T | null | undefined, what: string, where: string): T {
  need(value !== null && value !== undefined, `Nothing called "${what}" in ${where}.`);
  return value as T;
}

function indexOf(categories: Category[], label: string): number {
  const index = categories.findIndex((category) => category.label === label);
  need(index >= 0, `No category "${label}" among ${categories.map((c) => c.label).join(", ")}.`);
  return index;
}
